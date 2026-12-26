document.addEventListener('DOMContentLoaded', () => {
  const email = document.getElementById('email');
  const password = document.getElementById('password');
  const emailError = document.getElementById('emailError');
  const passwordError = document.getElementById('passwordError');
  const loginBtn = document.getElementById('loginBtn');
  const form = document.getElementById('loginForm');
  const toggle = document.getElementById('togglePassword');
  const message = document.getElementById('message');

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function validateEmail() {
    const val = email.value.trim();
    if (!val) {
      emailError.textContent = 'Email is required.';
      return false;
    }
    if (!emailPattern.test(val)) {
      emailError.textContent = 'Enter a valid email address.';
      return false;
    }
    emailError.textContent = '';
    return true;
  }

  function validatePassword() {
    const val = password.value;
    if (!val) {
      passwordError.textContent = 'Password is required.';
      return false;
    }
    if (val.length < 6) {
      passwordError.textContent = 'Password must be at least 6 characters.';
      return false;
    }
    passwordError.textContent = '';
    return true;
  }

  function updateButton() {
    loginBtn.disabled = !(validateEmail() && validatePassword());
  }

  email.addEventListener('input', updateButton);
  password.addEventListener('input', updateButton);

  toggle.addEventListener('click', () => {
    const type = password.getAttribute('type') === 'password' ? 'text' : 'password';
    password.setAttribute('type', type);
    toggle.textContent = type === 'password' ? 'Show' : 'Hide';
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    message.textContent = '';

    const okEmail = validateEmail();
    const okPass = validatePassword();

    if (!okEmail || !okPass) {
      updateButton();
      return;
    }

    // simulate login
    loginBtn.disabled = true;
    loginBtn.textContent = 'Signing in...';

    setTimeout(() => {
      loginBtn.textContent = 'Log In';
      loginBtn.disabled = false;
      form.reset();
      updateButton();
      message.textContent = 'Logged in successfully (demo).';
    }, 1000);
  });

  // initialize
  updateButton();
});