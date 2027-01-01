const { ObjectId } = require('mongodb');
const { useTestApp, registerUser, createHousehold, registerDevice, waitForEmail, codeIn, settle, sentPushes, sentEmails, getDB } = require('./helpers');
const { runDailyJobs } = require('../src/services/jobs');
const { todayIso, addDays } = require('../src/utils/dates');

describe('Shared features', () => {
  const ctx = useTestApp();
  let alice;
  let bob;
  let householdId;

  beforeAll(async () => {
    alice = await registerUser(ctx.app, 'Alice');
    bob = await registerUser(ctx.app, 'Bob');
    householdId = await createHousehold(alice, bob);
    await registerDevice(alice, 'token-alice');
    await registerDevice(bob, 'token-bob');
  });

  describe('Tasks', () => {
    test('are shared, and the assignee is notified', async () => {
      const created = await alice.api.post(`/api/tasks/${householdId}`, { title: 'Sortir les poubelles', assignedTo: bob.user.id });
      expect(created.status).toBe(201);
      await settle();
      expect(sentPushes).toEqual([expect.objectContaining({ tokens: ['token-bob'], title: 'Nouvelle tâche pour toi' })]);

      const list = await bob.api.get(`/api/tasks/${householdId}`);
      expect(list.body.tasks.map(t => t.title)).toContain('Sortir les poubelles');

      const done = await bob.api.post(`/api/tasks/${householdId}/${created.body.task.id}/toggle`);
      expect(done.body.task.done).toBe(true);
      expect(done.body.task.doneBy).toBe(bob.user.id);
    });

    test('a recurring task moves to its next date and to the next member', async () => {
      const today = todayIso();
      const created = await alice.api.post(`/api/tasks/${householdId}`, {
        title: 'Aspirateur', assignedTo: alice.user.id, dueDate: today, recurrence: { every: 'week', rotate: true }
      });
      const next = await alice.api.post(`/api/tasks/${householdId}/${created.body.task.id}/toggle`);
      expect(next.body.task.done).toBe(false);
      expect(next.body.task.dueDate).toBe(addDays(today, 7));
      expect(next.body.task.assignedTo).toBe(bob.user.id);
    });

    test('the assignee must be a member', async () => {
      const res = await alice.api.post(`/api/tasks/${householdId}`, { title: 'Vaisselle', assignedTo: new ObjectId().toString() });
      expect(res.body.task.assignedTo).toBeNull();
    });
  });

  describe('Swipe together', () => {
    test("it's a match only when every member liked the same recipe", async () => {
      await alice.api.post('/api/recipes', { title: 'Lasagnes' });
      await alice.api.post('/api/recipes', { title: 'Curry' });

      const session = (await alice.api.get(`/api/swipe/${householdId}/session`)).body.session;
      expect(session.recipeIds).toHaveLength(2);
      const [first, second] = session.recipeIds;

      let res = await alice.api.post(`/api/swipe/${householdId}/session/vote`, { recipeId: first, liked: true });
      expect(res.body.session.status).toBe('active');
      res = await bob.api.post(`/api/swipe/${householdId}/session/vote`, { recipeId: first, liked: false });
      expect(res.body.session.status).toBe('active');
      // Bob cannot see Alice's votes
      expect(res.body.session.myVotes).toEqual({ [first]: false });

      await alice.api.post(`/api/swipe/${householdId}/session/vote`, { recipeId: second, liked: true });
      sentPushes.length = 0;
      res = await bob.api.post(`/api/swipe/${householdId}/session/vote`, { recipeId: second, liked: true });
      expect(res.body.session.status).toBe('matched');
      expect(res.body.session.matchedRecipeId).toBe(second);

      await settle();
      expect(sentPushes).toEqual([expect.objectContaining({ tokens: ['token-alice'], title: "C'est un match ! 🎉" })]);
    });

    test('voting for a recipe outside the session is refused', async () => {
      const res = await alice.api.post(`/api/swipe/${householdId}/session/restart`);
      expect(res.body.session.round).toBe(2);
      const vote = await alice.api.post(`/api/swipe/${householdId}/session/vote`, { recipeId: new ObjectId().toString(), liked: true });
      expect(vote.status).toBe(404);
    });
  });

  describe('Meal plan and shopping list', () => {
    test('planned recipes go to the list, scaled to the servings and merged with what is there', async () => {
      const pasta = (await alice.api.post('/api/recipes', {
        title: 'Pâtes', servings: 2,
        ingredients: [{ name: 'Pâtes', quantity: 200, unit: 'g' }, { name: 'Crème', quantity: 20, unit: 'cl' }]
      })).body.recipe;
      await alice.api.post(`/api/shopping/${householdId}/add-item`, { name: 'creme ', quantity: 10, unit: 'cl' });

      const planned = await alice.api.put(`/api/meal-plans/${householdId}`, { date: '2026-10-19', slot: 'dinner', recipeId: pasta.id, servings: 4 });
      expect(planned.status).toBe(200);
      await alice.api.put(`/api/meal-plans/${householdId}`, { date: '2026-10-20', slot: 'lunch', label: 'Restaurant' });

      const week = await bob.api.get(`/api/meal-plans/${householdId}?from=2026-10-19&to=2026-10-25`);
      expect(week.body.entries).toHaveLength(2);

      const res = await bob.api.post(`/api/meal-plans/${householdId}/shopping`, { from: '2026-10-19', to: '2026-10-25' });
      expect(res.body.addedRecipes).toBe(1);
      const items = res.body.shoppingList.items;
      expect(items.find(i => i.name === 'Pâtes').quantity).toBe(400);
      // 10 cl added by hand + 40 cl from the recipe (20 cl for 2, planned for 4)
      const cream = items.filter(i => i.name.toLowerCase().startsWith('cr'));
      expect(cream).toHaveLength(1);
      expect(cream[0].quantity).toBe(50);

      // Pressing again does not double anything, unless asked to
      const quantityAfter = async body => (await bob.api.post(`/api/meal-plans/${householdId}/shopping`, {
        from: '2026-10-19', to: '2026-10-25', ...body
      })).body;
      const second = await quantityAfter({});
      expect([second.addedRecipes, second.alreadyAdded]).toEqual([0, 1]);
      expect(second.shoppingList.items.find(i => i.name === 'Pâtes').quantity).toBe(400);
      const again = await quantityAfter({ again: true });
      expect(again.shoppingList.items.find(i => i.name === 'Pâtes').quantity).toBe(800);

      // A meal that changes has to be added again
      await alice.api.put(`/api/meal-plans/${householdId}`, { date: '2026-10-19', slot: 'dinner', recipeId: pasta.id, servings: 2 });
      expect((await quantityAfter({})).addedRecipes).toBe(1);
    });

    test('items always use isChecked', async () => {
      const list = (await alice.api.get(`/api/shopping/${householdId}`)).body.shoppingList;
      const item = list.items[0];
      const res = await alice.api.patch(`/api/shopping/${householdId}/item/${item.id}`, { isChecked: true });
      const updated = res.body.shoppingList.items.find(i => i.id === item.id);
      expect(updated.isChecked).toBe(true);
      expect(updated.checked).toBeUndefined();
    });
  });

  describe('Documents', () => {
    test('files are stored encrypted and come back intact', async () => {
      const doc = (await alice.api.post(`/api/documents/${householdId}`, { title: 'Passeport', category: 'identite' })).body.document;
      const pdf = Buffer.from('%PDF-1.4\nsecret passport number 123456789\n%%EOF');

      const upload = await alice.api.put(`/api/documents/${householdId}/${doc.id}/file`)
        .set('Content-Type', 'application/pdf').set('X-File-Name', 'passeport.pdf').send(pdf);
      expect(upload.status).toBe(200);

      const chunks = await getDB().collection('document_files.chunks').find().toArray();
      const stored = Buffer.concat(chunks.map(chunk => chunk.data.buffer));
      expect(stored.includes(Buffer.from('secret passport'))).toBe(false);

      const download = await bob.api.get(`/api/documents/${householdId}/${doc.id}/file`).buffer(true).parse((res, cb) => {
        const parts = [];
        res.on('data', part => parts.push(part));
        res.on('end', () => cb(null, Buffer.concat(parts)));
      });
      expect(download.status).toBe(200);
      expect(download.headers['content-security-policy']).toBe('sandbox');
      expect(Buffer.compare(download.body, pdf)).toBe(0);
    });

    test('files that are not a PDF or a photo are refused', async () => {
      const doc = (await alice.api.post(`/api/documents/${householdId}`, { title: 'Page', category: 'autre' })).body.document;
      const res = await alice.api.put(`/api/documents/${householdId}/${doc.id}/file`)
        .set('Content-Type', 'application/pdf').send(Buffer.from('<html><script>alert(1)</script></html>'));
      expect(res.status).toBe(400);
    });

    test('expiry reminders: push to the member, email to a confirmed address, sent once', async () => {
      // Bob confirms his address
      await bob.api.post('/api/auth/verify-email/send');
      const email = await waitForEmail(m => m.to === bob.email && /Confirmez/.test(m.subject));
      await bob.api.post('/api/auth/verify-email', { code: codeIn(email) });

      await alice.api.post(`/api/documents/${householdId}`, {
        title: 'Carte d’identité de Bob', category: 'identite', memberId: bob.user.id, expiresAt: addDays(todayIso(), 6)
      });
      sentPushes.length = 0;
      sentEmails.length = 0;

      const first = await runDailyJobs({ force: true });
      expect(first.documents).toBe(1);
      await settle();
      expect(sentPushes).toEqual([expect.objectContaining({ tokens: ['token-bob'], title: 'Document à renouveler' })]);
      const reminder = await waitForEmail(m => m.to === bob.email);
      expect(reminder.subject).toContain('expire dans 6 jours');

      const second = await runDailyJobs({ force: true });
      expect(second.documents).toBe(0);
    });
  });

  describe('Recurring events', () => {
    const create = (fields = {}) => alice.api.post(`/api/calendar/${householdId}`, {
      title: 'Judo', date: addDays(todayIso(), -6), type: 'loisir', color: '#74B39D', recurrence: { every: 'week' }, ...fields
    });

    test('the reminder is sent once per occurrence', async () => {
      const created = await create();
      expect(created.body.event.recurrence).toEqual({ every: 'week' });
      await settle();
      sentPushes.length = 0;

      await runDailyJobs({ force: true });
      await runDailyJobs({ force: true });
      const reminders = sentPushes.filter(push => push.title === 'Demain');
      expect(reminders).toHaveLength(1);
      expect(reminders[0].body).toContain('Judo');
      await alice.api.delete(`/api/calendar/${householdId}/${created.body.event.id}`);
    });

    test('one occurrence can be removed, or the whole series', async () => {
      const { id } = (await create({ title: 'Piscine' })).body.event;
      const url = `/api/calendar/${householdId}/${id}`;
      const tomorrow = addDays(todayIso(), 1);

      expect((await alice.api.delete(`${url}?date=${todayIso()}`)).status).toBe(400);
      const res = await alice.api.delete(`${url}?date=${tomorrow}`);
      expect(res.body.event.excludedDates).toEqual([tomorrow]);

      sentPushes.length = 0;
      await runDailyJobs({ force: true });
      expect(sentPushes.filter(push => push.title === 'Demain')).toHaveLength(0);

      expect((await bob.api.delete(url)).status).toBe(403);
      await alice.api.delete(url);
      const events = (await alice.api.get(`/api/calendar/${householdId}`)).body.events;
      expect(events.some(event => event.id === id)).toBe(false);
    });

    test('the repetition can be removed, and cannot end before it starts', async () => {
      const { event } = (await create()).body;
      const { recurrence, ...single } = event;
      const res = await alice.api.put(`/api/calendar/${householdId}/${event.id}`, single);
      expect(res.body.event.recurrence).toBeUndefined();
      expect((await create({ recurrence: { every: 'week', until: '2020-01-01' } })).status).toBe(400);
    });
  });

  describe('Household expenses', () => {
    test('are shared, with the people concerned notified', async () => {
      sentPushes.length = 0;
      const res = await alice.api.post(`/api/expenses/${householdId}`, { label: 'Courses', amount: 4250, paidBy: alice.user.id });
      expect(res.status).toBe(201);
      expect(res.body.expense).toMatchObject({ kind: 'expense', amount: 4250, paidBy: alice.user.id });
      expect(res.body.expense.splitBetween.sort()).toEqual([alice.user.id, bob.user.id].sort());
      await settle();
      expect(sentPushes).toEqual([expect.objectContaining({ tokens: ['token-bob'], title: 'Nouvelle dépense' })]);

      const list = await bob.api.get(`/api/expenses/${householdId}`);
      expect(list.body.expenses).toHaveLength(1);
      expect((await bob.api.delete(`/api/expenses/${householdId}/${res.body.expense.id}`)).status).toBe(200);
      expect((await bob.api.get(`/api/expenses/${householdId}`)).body.expenses).toHaveLength(0);
    });

    test('a repayment goes from one person to another', async () => {
      const repay = body => bob.api.post(`/api/expenses/${householdId}`, { kind: 'repayment', amount: 2125, paidBy: bob.user.id, ...body });
      const res = await repay({ splitBetween: [alice.user.id] });
      expect(res.body.expense).toMatchObject({ kind: 'repayment', label: 'Remboursement', splitBetween: [alice.user.id] });
      expect((await repay({ splitBetween: [bob.user.id] })).status).toBe(400);
      expect((await repay({ splitBetween: [new ObjectId().toString()] })).status).toBe(400);
      expect((await repay({})).status).toBe(400);
    });

    test.each([0, -5, 'abc', null, 1e12])('amount %p is refused', async amount => {
      const res = await alice.api.post(`/api/expenses/${householdId}`, { label: 'X', amount, paidBy: alice.user.id });
      expect(res.status).toBe(400);
    });
  });

  test('a deleted recipe leaves the swipe in progress', async () => {
    const recipe = (await alice.api.post('/api/recipes', { title: 'À supprimer' })).body.recipe;
    await alice.api.post(`/api/swipe/${householdId}/session/restart`);
    await alice.api.delete(`/api/recipes/${recipe.id}`);
    const { session } = (await alice.api.get(`/api/swipe/${householdId}/session`)).body;
    expect(session.recipeIds).not.toContain(recipe.id);
  });

  test('profile pictures are shown to the household, and can be removed', async () => {
    const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    expect((await alice.api.put('/api/auth/profile', { avatar: pixel })).status).toBe(200);
    const aliceSeenByBob = async () => (await bob.api.get(`/api/households/${householdId}`)).body.household.members
      .find(member => member.userId === alice.user.id);
    expect((await aliceSeenByBob()).avatarUrl).toBe(pixel);
    await alice.api.put('/api/auth/profile', { avatar: null });
    expect((await aliceSeenByBob()).avatarUrl).toBeUndefined();
  });

  test('home widgets belong to the account, not to the household', async () => {
    const widgetsOf = async member => (await member.api.get('/api/auth/me')).body.user.homeWidgets;
    const saved = await alice.api.put('/api/auth/profile', { homeWidgets: ['calendar', 'tasks', 'tasks', 'unknown', { $gt: '' }] });
    expect(saved.body.user.homeWidgets).toEqual(['calendar', 'tasks']);
    expect(await widgetsOf(bob)).toBeUndefined();

    // Changing something else keeps them; an empty list removes them all
    await alice.api.put('/api/auth/profile', { displayName: alice.user.displayName });
    expect(await widgetsOf(alice)).toEqual(['calendar', 'tasks']);
    await alice.api.put('/api/auth/profile', { homeWidgets: [] });
    expect(await widgetsOf(alice)).toEqual([]);
  });

  describe('Notification settings', () => {
    test('a disabled type is not sent', async () => {
      const prefs = await bob.api.put('/api/notifications/prefs', { tasks: false, sms: true });
      expect(prefs.body.prefs.tasks).toBe(false);
      expect(prefs.body.prefs.sms).toBeUndefined();

      sentPushes.length = 0;
      await alice.api.post(`/api/tasks/${householdId}`, { title: 'Courses', assignedTo: bob.user.id });
      await settle();
      expect(sentPushes).toHaveLength(0);
      await bob.api.put('/api/notifications/prefs', { tasks: true });
    });
  });
});
