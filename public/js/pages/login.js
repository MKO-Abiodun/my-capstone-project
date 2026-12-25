import { login, signup } from '../api.js';
import { setSession, getSession } from '../session.js';

const status = document.querySelector('#status');
const loginForm = document.querySelector('#login');
const signupForm = document.querySelector('#signup');

if (getSession()) status.textContent = `Logged in as ${getSession().email}`;

async function complete(form, operation) {
  status.textContent = 'Please wait...';
  const data = new FormData(form);
  try {
    const result = await operation({
      email: String(data.get('email') ?? ''),
      password: String(data.get('password') ?? ''),
      role: String(data.get('role') ?? 'attendee'),
    });
    setSession(result.token, result.user);
    status.textContent = `Welcome, ${result.user.email}`;
  } catch (error) {
    status.textContent = error?.code === 'EMAIL_TAKEN'
      ? 'That email is already registered.'
      : error?.code === 'INVALID_CREDENTIALS'
        ? 'Invalid email or password.'
        : 'The request could not be completed.';
  }
}

loginForm.addEventListener('submit', (event) => {
  event.preventDefault();
  complete(loginForm, login);
});
signupForm.addEventListener('submit', (event) => {
  event.preventDefault();
  complete(signupForm, signup);
});
