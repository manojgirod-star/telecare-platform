document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('regForm');
  const fullName = document.getElementById('fullName');
  const age = document.getElementById('age');
  const gender = document.getElementById('gender');
  const phone = document.getElementById('phone');
  const email = document.getElementById('email');
  const password = document.getElementById('password');
  const confirm = document.getElementById('confirm');
  const registerBtn = document.getElementById('registerBtn');
  const message = document.getElementById('message');

  const nameError = document.getElementById('nameError');
  const ageError = document.getElementById('ageError');
  const genderError = document.getElementById('genderError');
  const phoneError = document.getElementById('phoneError');
  const emailError = document.getElementById('emailError');
  const passwordError = document.getElementById('passwordError');
  const confirmError = document.getElementById('confirmError');

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const phonePattern = /^\+?\d{7,15}$/; // simple international-ish pattern

  function validateName() {
    const val = fullName.value.trim();
    if (!val) {
      nameError.textContent = 'Name is required.'; return false;
    }
    nameError.textContent = '';
    return true;
  }

  function validateAge() {
    const val = Number(age.value);
    if (!age.value) { ageError.textContent = 'Age is required.'; return false; }
    if (!Number.isFinite(val) || val < 0 || val > 120) { ageError.textContent = 'Enter a valid age.'; return false; }
    ageError.textContent = '';
    return true;
  }

  function validateGender() {
    if (!gender.value) { genderError.textContent = 'Please select a gender.'; return false; }
    genderError.textContent = '';
    return true;
  }

  function validatePhone() {
    const val = phone.value.trim();
    if (!val) { phoneError.textContent = 'Phone is required.'; return false; }
    if (!phonePattern.test(val)) { phoneError.textContent = 'Enter a valid phone number.'; return false; }
    phoneError.textContent = '';
    return true;
  }

  function validateEmail() {
    const val = email.value.trim();
    if (!val) { emailError.textContent = 'Email is required.'; return false; }
    if (!emailPattern.test(val)) { emailError.textContent = 'Enter a valid email.'; return false; }
    emailError.textContent = '';
    return true;
  }

  function validatePassword() {
    const val = password.value;
    if (!val) { passwordError.textContent = 'Password is required.'; return false; }
    if (val.length < 6) { passwordError.textContent = 'Password must be at least 6 characters.'; return false; }
    passwordError.textContent = '';
    return true;
  }

  function validateConfirm() {
    if (confirm.value !== password.value) { confirmError.textContent = 'Passwords do not match.'; return false; }
    confirmError.textContent = '';
    return true;
  }

  function updateButton() {
    registerBtn.disabled = !(validateName() && validateAge() && validateGender() && validatePhone() && validateEmail() && validatePassword() && validateConfirm());
  }

  [fullName, age, gender, phone, email, password, confirm].forEach(el => el.addEventListener('input', updateButton));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    message.textContent = '';

    const ok = validateName() && validateAge() && validateGender() && validatePhone() && validateEmail() && validatePassword() && validateConfirm();
    if (!ok) { updateButton(); return; }

    registerBtn.disabled = true; registerBtn.textContent = 'Registering...';

    setTimeout(() => {
      registerBtn.disabled = false; registerBtn.textContent = 'Register';
      message.textContent = 'Registration successful (demo).';
      form.reset(); updateButton();
    }, 900);
  });

  updateButton();
});