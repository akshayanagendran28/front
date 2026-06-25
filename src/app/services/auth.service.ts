import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';

export interface AppUser {
  id: number;
  username: string;
  email: string;
  role: 'admin' | 'worker';
}

interface LoginResponse {
  access: string;
  refresh: string;
  user: AppUser;
}

// Use the same hostname the browser used to load the page, so this works
// both on localhost (PC) and over the network (phone) automatically.
const API_BASE = `http://${window.location.hostname}:8000/api`;

@Injectable({ providedIn: 'root' })
export class AuthService {
  // Signal holding the current logged-in user (null if logged out)
  currentUser = signal<AppUser | null>(this.loadUserFromStorage());

  constructor(private http: HttpClient, private router: Router) {}

  private loadUserFromStorage(): AppUser | null {
    const raw = localStorage.getItem('worklog_user');
    return raw ? JSON.parse(raw) : null;
  }

  login(username: string, password: string): Observable<LoginResponse> {
    return this.http
      .post<LoginResponse>(`${API_BASE}/auth/login/`, { username, password })
      .pipe(
        tap((res) => {
          localStorage.setItem('access_token', res.access);
          localStorage.setItem('refresh_token', res.refresh);
          localStorage.setItem('worklog_user', JSON.stringify(res.user));
          this.currentUser.set(res.user);
        })
      );
  }

  logout(): void {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('worklog_user');
    this.currentUser.set(null);
    this.router.navigate(['/login']);
  }

  isLoggedIn(): boolean {
    return !!localStorage.getItem('access_token');
  }

  isAdmin(): boolean {
    return this.currentUser()?.role === 'admin';
  }

  getAccessToken(): string | null {
    return localStorage.getItem('access_token');
  }
}
