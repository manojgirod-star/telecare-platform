// General utility functions
function showMessage(elementId, message, isError = false) {
    const el = document.getElementById(elementId);
    if (el) {
        el.textContent = message;
        el.className = isError ? 'error' : 'success';
    }
}

// Form validation utilities
function validateEmail(email) {
    const pattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return pattern.test(email);
}

function validatePassword(password) {
    return password && password.length >= 6;
}

// Video Call functionality
let localStream = null;

function initiateVideoCall() {
    // Create the modal if it doesn't exist
    let modal = document.getElementById('videoCallModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'videoCallModal';
        modal.className = 'telemed-modal';
        modal.innerHTML = `
            <div class="telemed-modal-content">
                <div class="telemed-modal-header">
                    <span id="videoModalTitle">🎥 Video Consultation</span>
                    <button class="telemed-modal-close" onclick="closeVideoCall()">&times;</button>
                </div>
                <div class="telemed-modal-body">
                    <div class="video-container">
                        <div class="video-box">
                            <video id="localVideo" autoplay playsinline muted></video>
                            <div class="video-label">You (Patient)</div>
                        </div>
                        <div class="video-box" style="background: #111;">
                            <div id="remotePlaceholder" style="text-align: center; color: #888;">
                                <div style="font-size: 2rem; margin-bottom: 0.5rem;">👨‍⚕️</div>
                                <div>Connecting to Doctor...</div>
                            </div>
                            <video id="remoteVideo" autoplay playsinline style="display: none;"></video>
                            <div class="video-label">Doctor (Consultant)</div>
                        </div>
                    </div>
                    <div class="video-controls">
                        <button class="btn-circle btn-mute-audio" id="muteAudioBtn" onclick="toggleMuteAudio()">🎤</button>
                        <button class="btn-circle btn-toggle-video" id="toggleVideoBtn" onclick="toggleVideoFeed()">📹</button>
                        <button class="btn-circle btn-hangup" onclick="closeVideoCall()">🛑</button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }

    // Check context and devices support
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        console.warn('Insecure context or mediaDevices unsupported. Starting simulated call...');
        showSimulatedVideoCall(modal);
        return;
    }

    // Try opening both video and audio
    navigator.mediaDevices.getUserMedia({ video: true, audio: true })
        .then(stream => {
            localStream = stream;
            modal.classList.add('active');
            const localVideo = document.getElementById('localVideo');
            if (localVideo) {
                localVideo.style.display = 'block';
                localVideo.srcObject = stream;
            }
            startDoctorSimulation(stream);
        })
        .catch(err => {
            console.warn('Unable to get video+audio, trying video-only:', err);
            // Fallback: try video-only
            navigator.mediaDevices.getUserMedia({ video: true })
                .then(stream => {
                    localStream = stream;
                    modal.classList.add('active');
                    const localVideo = document.getElementById('localVideo');
                    if (localVideo) {
                        localVideo.style.display = 'block';
                        localVideo.srcObject = stream;
                    }
                    startDoctorSimulation(stream);
                })
                .catch(err2 => {
                    console.error('All media acquisition failed. Starting simulated call...', err2);
                    showSimulatedVideoCall(modal);
                });
        });
}

function startDoctorSimulation(stream) {
    const modal = document.getElementById('videoCallModal');
    // Simulate doctor joining after 2.5 seconds
    setTimeout(() => {
        const placeholder = document.getElementById('remotePlaceholder');
        const remoteVideo = document.getElementById('remoteVideo');
        const modalTitle = document.getElementById('videoModalTitle');
        if (placeholder && remoteVideo && modal && modal.classList.contains('active')) {
            placeholder.style.display = 'none';
            remoteVideo.style.display = 'block';
            remoteVideo.srcObject = stream; // Stream self-view or mock doctor stream
            if (modalTitle) modalTitle.innerText = '🎥 Connected — Dr. Rajesh Kumar';
        }
    }, 2500);
}

function showSimulatedVideoCall(modal) {
    modal.classList.add('active');
    const localVideo = document.getElementById('localVideo');
    if (localVideo) {
        localVideo.style.display = 'none';
        const parent = localVideo.parentNode;
        let placeholder = parent.querySelector('.simulated-cam');
        if (!placeholder) {
            placeholder = document.createElement('div');
            placeholder.className = 'simulated-cam';
            placeholder.style.display = 'flex';
            placeholder.style.flexDirection = 'column';
            placeholder.style.justifyContent = 'center';
            placeholder.style.alignItems = 'center';
            placeholder.style.height = '100%';
            placeholder.style.background = '#1e293b';
            placeholder.style.color = '#38ef7d';
            placeholder.innerHTML = `
                <div style="font-size: 2.5rem; animation: pulse 1.5s infinite;">👤</div>
                <div style="font-size: 0.85rem; margin-top: 0.5rem; text-align:center; padding: 0 10px; font-weight:600;">Simulated Video Feed (No Webcam)</div>
                <div style="font-size: 0.75rem; color: #94a3b8; text-align:center; margin-top: 4px;">Camera access not resolved</div>
            `;
            parent.appendChild(placeholder);
        }
    }

    // Simulate doctor joining after 2.5 seconds
    setTimeout(() => {
        const placeholder = document.getElementById('remotePlaceholder');
        const remoteVideo = document.getElementById('remoteVideo');
        const modalTitle = document.getElementById('videoModalTitle');
        if (placeholder && modal.classList.contains('active')) {
            placeholder.style.display = 'none';
            if (remoteVideo) {
                remoteVideo.style.display = 'none';
                let docPlaceholder = remoteVideo.parentNode.querySelector('.simulated-cam-doc');
                if (!docPlaceholder) {
                    docPlaceholder = document.createElement('div');
                    docPlaceholder.className = 'simulated-cam-doc';
                    docPlaceholder.style.display = 'flex';
                    docPlaceholder.style.flexDirection = 'column';
                    docPlaceholder.style.justifyContent = 'center';
                    docPlaceholder.style.alignItems = 'center';
                    docPlaceholder.style.height = '100%';
                    docPlaceholder.style.background = '#0f172a';
                    docPlaceholder.style.color = '#00c6ff';
                    docPlaceholder.innerHTML = `
                        <div style="font-size: 2.5rem; animation: pulse 1.5s infinite;">👨‍⚕️</div>
                        <div style="font-size: 0.85rem; margin-top: 0.5rem; text-align:center; padding: 0 10px; font-weight: 600;">Dr. Rajesh Kumar (Online)</div>
                        <div style="font-size: 0.75rem; color: #64748b; text-align:center; margin-top: 4px;">Consultation Active</div>
                    `;
                    remoteVideo.parentNode.appendChild(docPlaceholder);
                }
            }
            if (modalTitle) modalTitle.innerText = '🎥 Connected — Dr. Rajesh Kumar';
        }
    }, 2500);
}

function closeVideoCall() {
    const modal = document.getElementById('videoCallModal');
    if (modal) {
        modal.classList.remove('active');
    }
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
        localStream = null;
    }
    const remoteVideo = document.getElementById('remoteVideo');
    if (remoteVideo) remoteVideo.srcObject = null;
    const localVideo = document.getElementById('localVideo');
    if (localVideo) localVideo.srcObject = null;
    
    const placeholder = document.getElementById('remotePlaceholder');
    if (placeholder) placeholder.style.display = 'block';
    if (remoteVideo) remoteVideo.style.display = 'none';
    
    // Clean up simulated cam placeholders
    if (localVideo) {
        const p1 = localVideo.parentNode.querySelector('.simulated-cam');
        if (p1) p1.remove();
        localVideo.style.display = 'block';
    }
    if (remoteVideo) {
        const p2 = remoteVideo.parentNode.querySelector('.simulated-cam-doc');
        if (p2) p2.remove();
        remoteVideo.style.display = 'block';
    }
    
    const modalTitle = document.getElementById('videoModalTitle');
    if (modalTitle) modalTitle.innerText = '🎥 Video Consultation';
}

function toggleMuteAudio() {
    if (localStream) {
        const audioTrack = localStream.getAudioTracks()[0];
        if (audioTrack) {
            audioTrack.enabled = !audioTrack.enabled;
            const btn = document.getElementById('muteAudioBtn');
            if (btn) {
                if (audioTrack.enabled) {
                    btn.classList.remove('muted');
                    btn.innerHTML = '🎤';
                } else {
                    btn.classList.add('muted');
                    btn.innerHTML = '🔇';
                }
            }
        }
    }
}

function toggleVideoFeed() {
    if (localStream) {
        const videoTrack = localStream.getVideoTracks()[0];
        if (videoTrack) {
            videoTrack.enabled = !videoTrack.enabled;
            const btn = document.getElementById('toggleVideoBtn');
            if (btn) {
                if (videoTrack.enabled) {
                    btn.classList.remove('stopped');
                    btn.innerHTML = '📹';
                } else {
                    btn.classList.add('stopped');
                    btn.innerHTML = '🚫';
                }
            }
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const navToggle = document.querySelector('[data-nav-toggle]');
    const primaryNavigation = document.getElementById('primaryNavigation');
    if (!navToggle || !primaryNavigation) return;

    const setNavigationOpen = isOpen => {
        navToggle.setAttribute('aria-expanded', String(isOpen));
        navToggle.setAttribute('aria-label', isOpen ? 'Close navigation' : 'Open navigation');
        primaryNavigation.classList.toggle('is-open', isOpen);
    };

    navToggle.addEventListener('click', () => {
        setNavigationOpen(navToggle.getAttribute('aria-expanded') !== 'true');
    });
    primaryNavigation.addEventListener('click', event => {
        if (event.target instanceof Element && event.target.closest('a')) {
            setNavigationOpen(false);
        }
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && navToggle.getAttribute('aria-expanded') === 'true') {
            setNavigationOpen(false);
            navToggle.focus();
        }
    });
});

// Emergency Ambulance dispatch simulation
function triggerEmergency() {
    let modal = document.getElementById('emergencyModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'emergencyModal';
        modal.className = 'telemed-modal';
        modal.innerHTML = `
            <div class="telemed-modal-content">
                <div class="telemed-modal-header emergency-header">
                    <span>🚨 Emergency Medical Response</span>
                    <button class="telemed-modal-close" onclick="closeEmergency()">&times;</button>
                </div>
                <div class="telemed-modal-body" style="text-align: center;">
                    <div class="emergency-pulse">
                        <span>🚨</span>
                    </div>
                    <h3 style="color: var(--danger); margin-bottom: 0.5rem;" id="emergencyStatus">Registering Emergency...</h3>
                    <p class="muted" id="emergencyLog" style="font-size: 0.95rem; line-height: 1.6; margin-bottom: 1.5rem;">Connecting to emergency dispatch center...</p>
                    
                    <div id="ambulanceAnimationArea" style="display: none;">
                        <div class="ambulance-track">
                            <div class="ambulance-car">🚑💨</div>
                        </div>
                        <div style="background: #eef9ff; border: 1px dashed var(--primary); border-radius: 8px; padding: 0.75rem; margin-top: 1rem;">
                            <p style="font-weight: 600; color: var(--primary); font-size: 0.9rem;">DISPATCH DETAILED SUMMARY</p>
                            <p style="font-size: 0.85rem; margin-top: 0.25rem;" id="dispatchSummary">Hospital: Secunderabad General Emergency<br>ETA: 4 Minutes (1.2 km away)</p>
                        </div>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }

    modal.classList.add('active');
    
    const statusEl = document.getElementById('emergencyStatus');
    const logEl = document.getElementById('emergencyLog');
    const animationArea = document.getElementById('ambulanceAnimationArea');

    // Speech synthesis announcement
    speakTTS("Emergency initiated. Locating your position and contacting the nearest ambulance services.");

    // Step 1: Locate position
    setTimeout(() => {
        if (!modal.classList.contains('active')) return;
        statusEl.innerText = 'Locating Position...';
        logEl.innerHTML = 'GPS Position Resolved:<br><strong>17.3850° N, 78.4867° E (Secunderabad, Telangana)</strong>';
        speakTTS("GPS position resolved. Scanning for nearest active medical response vehicles.");
    }, 1500);

    // Step 2: Contact Ambulance
    setTimeout(() => {
        if (!modal.classList.contains('active')) return;
        statusEl.innerText = 'Contacting Ambulance Services...';
        logEl.innerHTML = 'Establishing secure handshake with nearby response vehicles...';
    }, 3000);

    // Step 3: Dispatch Confirmation
    setTimeout(() => {
        if (!modal.classList.contains('active')) return;
        statusEl.innerText = 'Ambulance Dispatched!';
        logEl.innerHTML = 'Ambulance <strong>Unit #A-412</strong> from <strong>Secunderabad General Emergency Hospital</strong> is on the way!';
        if (animationArea) animationArea.style.display = 'block';
        speakTTS("Ambulance dispatched. estimated time of arrival is four minutes. Please stay calm.");
    }, 4500);
}

function closeEmergency() {
    const modal = document.getElementById('emergencyModal');
    if (modal) {
        modal.classList.remove('active');
        // Reset contents after close animation
        setTimeout(() => {
            const statusEl = document.getElementById('emergencyStatus');
            const logEl = document.getElementById('emergencyLog');
            const animationArea = document.getElementById('ambulanceAnimationArea');
            if (statusEl) statusEl.innerText = 'Registering Emergency...';
            if (logEl) logEl.innerText = 'Connecting to emergency dispatch center...';
            if (animationArea) animationArea.style.display = 'none';
        }, 300);
    }
}

function speakTTS(text) {
    if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel(); // Cancel any ongoing speech
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.0;
        
        // Find a suitable voice if possible
        const voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
            // Find English voice
            const voice = voices.find(v => v.lang.startsWith('en')) || voices[0];
            utterance.voice = voice;
        }
        window.speechSynthesis.speak(utterance);
    }
}

// AI Diagnosis scan camera logic
let aiScanStream = null;
let recommendedDoctorId = 4; // Dr Neha Gupta by default

function initiateAiScan() {
    let modal = document.getElementById('aiScanModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'aiScanModal';
        modal.className = 'telemed-modal';
        modal.innerHTML = `
            <div class="telemed-modal-content" style="max-width: 600px;">
                <div class="telemed-modal-header" style="background: linear-gradient(135deg, #11998e, #38ef7d);">
                    <span>🔍 AI Disease Diagnosis Scan</span>
                    <button class="telemed-modal-close" onclick="closeAiScan()">&times;</button>
                </div>
                <div class="telemed-modal-body">
                    <div style="margin-bottom: 1rem; text-align: center;">
                        <label for="scanType" style="display: inline-block; margin-right: 0.5rem; font-weight: 600;">Choose Scan Type:</label>
                        <select id="scanType" style="width: auto; display: inline-block; padding: 0.25rem 0.5rem; border-radius: 6px;">
                            <option value="skin">Skin Scan (Dermatology)</option>
                            <option value="eye">Eye Scan (Ophthalmology)</option>
                            <option value="general">General Screening</option>
                        </select>
                    </div>

                    <div id="cameraArea" style="position: relative; width: 100%; height: 300px; background: #000; border-radius: 8px; overflow: hidden; display: flex; justify-content: center; align-items: center; border: 2px solid var(--border);">
                        <video id="scanVideo" autoplay playsinline muted style="width: 100%; height: 100%; object-fit: cover;"></video>
                        <canvas id="scanCanvas" style="display: none; width: 100%; height: 100%; object-fit: cover;"></canvas>
                        
                        <!-- Analyzing Overlay -->
                        <div id="scanAnalysisOverlay" style="display: none; position: absolute; inset: 0; background: rgba(0,0,0,0.75); color: white; flex-direction: column; justify-content: center; align-items: center; gap: 1rem;">
                            <div class="spinner" style="width: 50px; height: 50px; border: 5px solid rgba(255,255,255,0.2); border-top-color: #38ef7d; border-radius: 50%; animation: spin 1s infinite linear;"></div>
                            <div id="analysisStageText" style="font-weight: 600; text-align: center; padding: 0 1rem;">Resolving Image Resolution...</div>
                        </div>
                    </div>

                    <!-- Scan Results -->
                    <div id="scanResultArea" style="display: none; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 1.25rem; margin-top: 1rem;">
                        <h4 style="color: #15803d; margin-bottom: 0.5rem; display: flex; align-items: center; gap: 0.5rem;">
                            ✅ Analysis Report Generated
                        </h4>
                        <div style="font-size: 0.95rem; line-height: 1.5; color: var(--dark);" id="scanResultReport">
                            <!-- Populated dynamically -->
                        </div>
                        <div style="margin-top: 1rem; display: flex; justify-content: space-between; gap: 1rem;">
                            <button onclick="resetScan()" class="btn btn-secondary" style="font-size: 0.85rem; padding: 0.5rem 1rem;">Scan Again</button>
                            <button onclick="bookDocFromScan()" id="bookDocBtn" class="btn btn-primary" style="font-size: 0.85rem; padding: 0.5rem 1rem; background: #15803d;">Book Recommended Doctor</button>
                        </div>
                    </div>

                    <!-- Capture Button area -->
                    <div id="scanControlButtons" style="display: flex; justify-content: center; margin-top: 1.25rem;">
                        <button onclick="captureScanImage()" class="btn" style="background: linear-gradient(135deg, #11998e, #38ef7d); color: white; font-weight: 600; display: flex; align-items: center; gap: 0.5rem; border: none; border-radius: 20px; padding: 0.75rem 2rem;">
                            📷 Capture Frame & Analyze
                        </button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        
        // Add spinner rotation animation dynamically if not already in stylesheet
        const style = document.createElement('style');
        style.textContent = `
            @keyframes spin {
                0% { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
            }
        `;
        document.head.appendChild(style);
    }

    // Check context and devices support
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        console.warn('Insecure context or mediaDevices unsupported. Starting simulated scan...');
        showSimulatedAiScan(modal);
        return;
    }

    // Open Camera
    navigator.mediaDevices.getUserMedia({ video: true })
        .then(stream => {
            aiScanStream = stream;
            modal.classList.add('active');
            
            const scanVideo = document.getElementById('scanVideo');
            const scanCanvas = document.getElementById('scanCanvas');
            const resultArea = document.getElementById('scanResultArea');
            const overlay = document.getElementById('scanAnalysisOverlay');
            const controls = document.getElementById('scanControlButtons');
            
            scanVideo.style.display = 'block';
            scanCanvas.style.display = 'none';
            resultArea.style.display = 'none';
            overlay.style.display = 'none';
            controls.style.display = 'flex';
            
            if (scanVideo) {
                scanVideo.srcObject = stream;
            }
        })
        .catch(err => {
            console.warn('Error opening camera for AI Scan, starting simulation:', err);
            showSimulatedAiScan(modal);
        });
}

function showSimulatedAiScan(modal) {
    modal.classList.add('active');
    const scanVideo = document.getElementById('scanVideo');
    if (scanVideo) {
        scanVideo.style.display = 'none';
        const parent = scanVideo.parentNode;
        let placeholder = parent.querySelector('.simulated-scan-cam');
        if (!placeholder) {
            placeholder = document.createElement('div');
            placeholder.className = 'simulated-scan-cam';
            placeholder.style.display = 'flex';
            placeholder.style.flexDirection = 'column';
            placeholder.style.justifyContent = 'center';
            placeholder.style.alignItems = 'center';
            placeholder.style.height = '100%';
            placeholder.style.background = '#111827';
            placeholder.style.color = '#38ef7d';
            placeholder.innerHTML = `
                <div style="font-size: 3rem; animation: scan-line 2.5s infinite ease-in-out;">🔍</div>
                <div style="font-size: 0.85rem; margin-top: 0.5rem; font-weight: 600;">Simulated Diagnostic Viewfinder</div>
                <div style="font-size: 0.75rem; color: #6b7280; margin-top: 4px;">Alignment Target: Center area on skin/eye</div>
                <style>
                    @keyframes scan-line {
                        0% { transform: translateY(-12px) scale(0.95); opacity: 0.7; color: #38ef7d; }
                        50% { transform: translateY(12px) scale(1.05); opacity: 1; color: #11998e; }
                        100% { transform: translateY(-12px) scale(0.95); opacity: 0.7; color: #38ef7d; }
                    }
                </style>
            `;
            parent.appendChild(placeholder);
        } else {
            placeholder.style.display = 'flex';
        }
    }
    
    const scanCanvas = document.getElementById('scanCanvas');
    const resultArea = document.getElementById('scanResultArea');
    const overlay = document.getElementById('scanAnalysisOverlay');
    const controls = document.getElementById('scanControlButtons');
    
    if (scanCanvas) scanCanvas.style.display = 'none';
    if (resultArea) resultArea.style.display = 'none';
    if (overlay) overlay.style.display = 'none';
    if (controls) controls.style.display = 'flex';
}

function closeAiScan() {
    const modal = document.getElementById('aiScanModal');
    if (modal) modal.classList.remove('active');
    
    if (aiScanStream) {
        aiScanStream.getTracks().forEach(track => track.stop());
        aiScanStream = null;
    }

    const scanVideo = document.getElementById('scanVideo');
    if (scanVideo) {
        const placeholder = scanVideo.parentNode.querySelector('.simulated-scan-cam');
        if (placeholder) placeholder.remove();
        scanVideo.style.display = 'block';
    }
}

function resetScan() {
    const scanVideo = document.getElementById('scanVideo');
    const scanCanvas = document.getElementById('scanCanvas');
    const resultArea = document.getElementById('scanResultArea');
    const overlay = document.getElementById('scanAnalysisOverlay');
    const controls = document.getElementById('scanControlButtons');
    
    if (aiScanStream) {
        scanVideo.style.display = 'block';
    } else {
        const placeholder = scanVideo.parentNode.querySelector('.simulated-scan-cam');
        if (placeholder) placeholder.style.display = 'flex';
    }
    
    scanCanvas.style.display = 'none';
    resultArea.style.display = 'none';
    overlay.style.display = 'none';
    controls.style.display = 'flex';
}

function captureScanImage() {
    const scanVideo = document.getElementById('scanVideo');
    const scanCanvas = document.getElementById('scanCanvas');
    const overlay = document.getElementById('scanAnalysisOverlay');
    const stageText = document.getElementById('analysisStageText');
    const controls = document.getElementById('scanControlButtons');
    const scanType = document.getElementById('scanType').value;
    
    if (!scanVideo || !scanCanvas || !overlay || !controls) return;
    
    const isSimulated = !aiScanStream;
    
    if (!isSimulated) {
        // Draw current video frame to canvas
        const context = scanCanvas.getContext('2d');
        scanCanvas.width = scanVideo.videoWidth || 640;
        scanCanvas.height = scanVideo.videoHeight || 480;
        context.drawImage(scanVideo, 0, 0, scanCanvas.width, scanCanvas.height);
        scanVideo.style.display = 'none';
        scanCanvas.style.display = 'block';
    } else {
        // Hide simulated placeholder and draw simulated mock check image to canvas
        const placeholder = scanVideo.parentNode.querySelector('.simulated-scan-cam');
        if (placeholder) placeholder.style.display = 'none';
        
        const context = scanCanvas.getContext('2d');
        scanCanvas.width = 640;
        scanCanvas.height = 480;
        
        if (scanType === 'skin') {
            // Draw simulated skin patch
            context.fillStyle = '#ffdede';
            context.fillRect(0, 0, 640, 480);
            context.fillStyle = '#e11d48';
            context.beginPath();
            context.arc(320, 240, 70, 0, 2 * Math.PI);
            context.fill();
            context.fillStyle = '#f43f5e';
            context.beginPath();
            context.arc(290, 210, 30, 0, 2 * Math.PI);
            context.arc(350, 270, 45, 0, 2 * Math.PI);
            context.fill();
        } else if (scanType === 'eye') {
            // Draw simulated eye structure
            context.fillStyle = '#ffffff';
            context.fillRect(0, 0, 640, 480);
            
            // Draw red blood vessels
            context.strokeStyle = '#ef4444';
            context.lineWidth = 2.5;
            context.beginPath();
            context.moveTo(150, 240);
            context.bezierCurveTo(200, 200, 250, 280, 320, 240);
            context.moveTo(320, 240);
            context.bezierCurveTo(380, 200, 430, 280, 490, 240);
            context.stroke();
            
            // Draw iris
            context.fillStyle = '#3b82f6';
            context.beginPath();
            context.arc(320, 240, 60, 0, 2 * Math.PI);
            context.fill();
            // Pupil
            context.fillStyle = '#000000';
            context.beginPath();
            context.arc(320, 240, 25, 0, 2 * Math.PI);
            context.fill();
        } else {
            // Draw generic healthy screen
            context.fillStyle = '#f0fdf4';
            context.fillRect(0, 0, 640, 480);
            context.fillStyle = '#22c55e';
            context.font = '24px Inter, sans-serif';
            context.fillText("GENERIC SCREENING GRID", 180, 240);
        }
        scanCanvas.style.display = 'block';
    }
    
    // Switch views
    overlay.style.display = 'flex';
    controls.style.display = 'none';
    
    // Simulated stages
    setTimeout(() => { if(overlay.style.display !== 'none') stageText.innerText = "Segmenting region of interest..."; }, 700);
    setTimeout(() => { if(overlay.style.display !== 'none') stageText.innerText = "Running neural feature map classifications (ResNet)..."; }, 1400);
    setTimeout(() => { if(overlay.style.display !== 'none') stageText.innerText = "Correlating pixel markers with infection patterns..."; }, 2100);
    
    setTimeout(() => {
        overlay.style.display = 'none';
        
        const resultArea = document.getElementById('scanResultArea');
        const reportText = document.getElementById('scanResultReport');
        
        let condition = "";
        let probability = "";
        let docRecommendation = "";
        let details = "";
        
        if (scanType === 'skin') {
            condition = "Skin Infection Detected (Atopic Dermatitis / Rash)";
            probability = "91.8%";
            recommendedDoctorId = 4; // Dr. Neha Gupta (Dermatologist)
            docRecommendation = "Dr. Neha Gupta (Dermatologist)";
            details = "Analysis reveals scaling patches indicating a mild localized skin infection or contact dermatitis. Apply soothing moisturizer and avoid scratching.";
        } else if (scanType === 'eye') {
            condition = "Eye Infection Screened (Mild Conjunctivitis)";
            probability = "87.4%";
            recommendedDoctorId = 1; // Dr. Rajesh Kumar (General Physician)
            docRecommendation = "Dr. Rajesh Kumar (General Physician)";
            details = "Analyzed eye structure shows elevated vascular redness suggesting early conjunctivitis (pink eye). Please wash eyes with clean cool water and avoid rubbing.";
        } else {
            condition = "Healthy Skin Scan / No Anomalies Found";
            probability = "95.6%";
            recommendedDoctorId = 1; // Dr. Rajesh Kumar
            docRecommendation = "Dr. Rajesh Kumar (General Physician)";
            details = "AI scans did not detect significant abnormal surface irregularities or inflammation markers. Keep hydrated and maintain standard hygiene!";
        }
        
        reportText.innerHTML = `
            <p><strong>Primary Finding:</strong> <span style="color: #dc3545; font-weight: 700;">${condition}</span></p>
            <p><strong>Confidence Match Score:</strong> <span style="font-weight: 700;">${probability}</span></p>
            <p style="margin-top: 0.5rem; font-size: 0.9rem; border-left: 3px solid #15803d; padding-left: 0.5rem; color: #1e3a24;"><em>${details}</em></p>
            <p style="margin-top: 0.5rem;"><strong>Recommended Specialist:</strong> ${docRecommendation}</p>
            <p style="font-size: 0.75rem; color: var(--muted); margin-top: 0.75rem; border-top: 1px solid #e2e8f0; padding-top: 0.5rem;">⚠️ DISCLAIMER: This is a diagnostic simulation screen. Please book an official checkup for accurate medical verification.</p>
        `;
        
        resultArea.style.display = 'block';
    }, 2800);
}

function bookDocFromScan() {
    closeAiScan();
    const select = document.getElementById('doctorSelect');
    if (select) {
        select.value = recommendedDoctorId;
        select.dispatchEvent(new Event('change'));
        
        const form = document.getElementById('appointmentForm');
        if (form) {
            form.scrollIntoView({ behavior: 'smooth' });
            
            const reason = document.getElementById('reason');
            if (reason) {
                const scanType = document.getElementById('scanType').value;
                reason.value = `AI Scan indicated potential ${scanType === 'skin' ? 'Skin Infection' : scanType === 'eye' ? 'Eye Infection' : 'screening requirement'}. Booking consult for confirmation.`;
            }
        }
    }
}
