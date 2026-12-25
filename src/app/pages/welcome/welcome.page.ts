import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { IonContent, NavController } from '@ionic/angular/standalone';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-welcome',
  templateUrl: './welcome.page.html',
  styleUrls: ['./welcome.page.scss'],
  standalone: true,
  imports: [IonContent]
})
export class WelcomePage implements OnInit {
  constructor(
    private authService: AuthService,
    private router: Router,
    private navController: NavController
  ) {}

  ngOnInit() {
    // Si déjà connecté, rediriger vers l'app
    if (this.authService.isAuthenticated()) {
      this.navController.navigateRoot('/tabs/home');
    }
  }

  goToLogin() {
    this.router.navigate(['/auth/login']);
  }

  goToRegister() {
    this.router.navigate(['/auth/register']);
  }
}
