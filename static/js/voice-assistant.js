// Voice Assistant functionality
const voiceAssistant = {
    isListening: false,
    recognition: null,

    init() {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRecognition) {
            this.recognition = new SpeechRecognition();
            this.recognition.continuous = false;
            this.recognition.interimResults = false;
            
            // Map selected UI language to speech recognition locale
            const langMap = {
                'en': 'en-US',
                'hi': 'hi-IN',
                'te': 'te-IN',
                'mr': 'mr-IN'
            };
            this.recognition.lang = langMap[window.currentLanguage || currentLanguage || 'en'] || 'en-US';

            this.recognition.onstart = () => {
                this.isListening = true;
                const btn = document.getElementById('voiceBtn');
                if (btn) btn.style.color = 'red';
                const mainBtn = document.querySelector('.btn-voice');
                if (mainBtn) mainBtn.innerHTML = '🛑 <span>Listening...</span>';
            };

            this.recognition.onend = () => {
                this.isListening = false;
                const btn = document.getElementById('voiceBtn');
                if (btn) btn.style.color = 'white';
                const mainBtn = document.querySelector('.btn-voice');
                if (mainBtn) mainBtn.innerHTML = '🎤 <span>Voice Assistant</span>';
            };

            this.recognition.onresult = (event) => {
                let transcript = '';
                for (let i = event.resultIndex; i < event.results.length; i++) {
                    transcript += event.results[i][0].transcript;
                }
                this.handleVoiceCommand(transcript);
            };

            this.recognition.onerror = (event) => {
                console.error('Voice recognition error:', event.error);
            };
        }

        const voiceBtn = document.getElementById('voiceBtn');
        if (voiceBtn) {
            voiceBtn.addEventListener('click', () => this.toggleListening());
        }
    },

    toggleListening() {
        if (!this.recognition) {
            alert('Voice Assistant is not supported in your browser');
            return;
        }

        if (this.isListening) {
            this.recognition.stop();
        } else {
            // Update language dynamically in case user switched it
            const langMap = {
                'en': 'en-US',
                'hi': 'hi-IN',
                'te': 'te-IN',
                'mr': 'mr-IN'
            };
            this.recognition.lang = langMap[window.currentLanguage || currentLanguage || 'en'] || 'en-US';
            this.recognition.start();
        }
    },

    handleVoiceCommand(transcript) {
        // Send directly to the chatbot input if it exists
        const chatbotInput = document.getElementById('chatbotInput');
        if (chatbotInput) {
            chatbotInput.value = transcript;
            // Speak confirmation
            this.speak(`Typing: ${transcript}`);
            
            // Automatically trigger chatbot sending
            setTimeout(() => {
                sendChatMessage();
            }, 800);
            return;
        }

        // Fallback for global commands
        const commands = {
            'book appointment': () => {
                document.querySelector('#appointmentForm')?.scrollIntoView({ behavior: 'smooth' });
                alert('Navigate to Book Appointment section');
            },
            'video call': () => {
                if (typeof initiateVideoCall === 'function') initiateVideoCall();
            },
            'show appointments': () => {
                document.querySelector('#appointmentsList')?.scrollIntoView({ behavior: 'smooth' });
            },
            'show prescriptions': () => {
                document.querySelector('#prescriptionsList')?.scrollIntoView({ behavior: 'smooth' });
            }
        };

        const transcriptLower = transcript.toLowerCase();
        for (const [cmd, action] of Object.entries(commands)) {
            if (transcriptLower.includes(cmd)) {
                action();
                this.speak(`Executing ${cmd}`);
                return;
            }
        }

        this.speak(`I didn't understand that. Try saying book appointment, video call, or show appointments`);
    },

    speak(text) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 0.9;
        window.speechSynthesis.speak(utterance);
    }
};

function startVoiceAssistant() {
    if (!voiceAssistant.recognition) {
        voiceAssistant.init();
    }
    voiceAssistant.toggleListening();
}

// Initialize on page load
window.addEventListener('DOMContentLoaded', () => {
    voiceAssistant.init();
});
