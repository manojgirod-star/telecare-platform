document.addEventListener('DOMContentLoaded', () => {
  // Sample data
  const patients = [
    { id: 1, name: 'Sunita Sharma', age: 42, phone: '+919876543210', email: 'sunita@example.com', notes: 'Diabetic'},
    { id: 2, name: 'Ramesh Gupta', age: 55, phone: '+919812345678', email: 'ramesh@example.com', notes: 'Hypertension'},
    { id: 3, name: 'Anita Roy', age: 29, phone: '+919700112233', email: 'anita@example.com', notes: 'Routine checkup'},
  ];

  const appointments = [
    { id: 101, patientId: 1, time: '2026-06-24 10:00', reason: 'Follow-up glucose' },
    { id: 102, patientId: 2, time: '2026-06-24 11:30', reason: 'BP check' },
    { id: 103, patientId: 3, time: '2026-06-24 12:00', reason: 'Consultation' },
  ];

  const prescriptions = {}; // patientId -> [ {text, date} ]

  // DOM refs
  const patientList = document.getElementById('patientList');
  const appointmentsList = document.getElementById('appointments');
  const appointmentDetails = document.getElementById('appointmentDetails');
  const prescriptionsArea = document.getElementById('prescriptionsArea');
  const prescText = document.getElementById('prescriptionText');
  const saveBtn = document.getElementById('savePrescription');
  const search = document.getElementById('search');

  let selectedPatientId = null;

  function renderPatients(list) {
    patientList.innerHTML = '';
    list.forEach(p => {
      const li = document.createElement('li');
      li.dataset.id = p.id;
      li.innerHTML = `<div class="patient-meta">${p.name} <span class="patient-sub">• ${p.age} yrs</span></div><div class="patient-sub">${p.phone}</div>`;
      li.addEventListener('click', () => selectPatient(p.id));
      if (p.id === selectedPatientId) li.classList.add('active');
      patientList.appendChild(li);
    });
  }

  function renderAppointments() {
    appointmentsList.innerHTML = '';
    const list = appointments.filter(a => a.patientId === selectedPatientId);
    if (!list.length) {
      appointmentsList.innerHTML = '<li class="muted">No upcoming appointments for this patient.</li>';
      return;
    }
    list.forEach(a => {
      const li = document.createElement('li');
      li.innerHTML = `<strong>${a.time}</strong><div class="muted">${a.reason}</div>`;
      appointmentsList.appendChild(li);
    });
  }

  function renderDetails() {
    const p = patients.find(x => x.id === selectedPatientId);
    if (!p) {
      appointmentDetails.innerHTML = '<p class="muted">Select a patient to view appointments.</p>';
      prescriptionsArea.innerHTML = '<p class="muted">Select a patient to view or add prescriptions.</p>';
      prescText.value = '';
      return;
    }
    appointmentDetails.innerHTML = `<p><strong>${p.name}</strong> — ${p.age} yrs</p><p class="muted">${p.email} • ${p.phone}</p><p style="margin-top:8px">${p.notes || ''}</p>`;

    // prescriptions
    const list = prescriptions[p.id] || [];
    if (!list.length) {
      prescriptionsArea.innerHTML = '<p class="muted">No prescriptions yet.</p>';
    } else {
      prescriptionsArea.innerHTML = list.map(r => `<div class="card" style="padding:10px;margin-bottom:8px;border-radius:8px;background:#fbfeff"><div style="font-size:13px;color:#0f172a">${r.text}</div><div class="muted" style="font-size:12px">${r.date}</div></div>`).join('');
    }
    prescText.value = '';
  }

  function selectPatient(id) {
    selectedPatientId = id;
    renderPatients(filteredPatients(search.value || ''));
    renderAppointments();
    renderDetails();
  }

  function filteredPatients(q) {
    const term = (q || '').toLowerCase();
    return patients.filter(p => p.name.toLowerCase().includes(term) || p.phone.includes(term) || p.email.toLowerCase().includes(term));
  }

  search.addEventListener('input', (e) => {
    renderPatients(filteredPatients(e.target.value));
  });

  saveBtn.addEventListener('click', () => {
    if (!selectedPatientId) { alert('Select a patient first.'); return; }
    const text = prescText.value.trim();
    if (!text) { alert('Prescription text cannot be empty.'); return; }
    const entry = { text, date: new Date().toLocaleString() };
    if (!prescriptions[selectedPatientId]) prescriptions[selectedPatientId] = [];
    prescriptions[selectedPatientId].unshift(entry);
    renderDetails();
  });

  // initial render
  renderPatients(patients);
});