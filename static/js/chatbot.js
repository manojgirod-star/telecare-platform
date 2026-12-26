const chatHistory = [];
let currentConversationId = null;
let conversationSearchTimer = null;

function addMessageTimestamp(element, value) {
    if (element.querySelector('.chat-message-time')) return;
    const time = document.createElement('time');
    const now = value ? new Date(value.replace(' ', 'T')) : new Date();
    time.className = 'chat-message-time';
    time.dateTime = now.toISOString();
    time.textContent = now.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
    element.appendChild(time);
}

function createChatMessage(text, kind, timestamp) {
    const element = document.createElement('div');
    element.className = `message ${kind}-message`;
    const content = document.createElement('span');
    content.className = 'chat-message-content';
    content.textContent = text;
    element.appendChild(content);
    addMessageTimestamp(element, timestamp);
    return element;
}

function appendChatMessage(text, kind, timestamp) {
    const messages = document.getElementById('chatbotMessages');
    const element = createChatMessage(text, kind, timestamp);
    messages.appendChild(element);
    messages.scrollTop = messages.scrollHeight;
    return element;
}

function addMedicalSources(sources) {
    if (!Array.isArray(sources) || sources.length === 0) return;
    const messages = document.getElementById('chatbotMessages');
    const container = document.createElement('section');
    container.className = 'chat-medical-sources';
    container.appendChild(Object.assign(document.createElement('strong'), {
        textContent: 'Reviewed medical sources'
    }));
    const list = document.createElement('ul');
    sources.forEach(source => {
        if (!source || typeof source.url !== 'string' || !source.url.startsWith('https://')) return;
        const item = document.createElement('li');
        const link = document.createElement('a');
        link.href = source.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = `${source.organization}: ${source.title}`;
        item.appendChild(link);
        const metadata = [source.version, source.verified_on ? `Verified ${source.verified_on}` : '']
            .filter(Boolean).join(' · ');
        if (metadata) {
            const note = document.createElement('small');
            note.textContent = metadata;
            item.appendChild(note);
        }
        list.appendChild(item);
    });
    if (!list.childElementCount) return;
    container.appendChild(list);
    messages.appendChild(container);
    messages.scrollTop = messages.scrollHeight;
}

function formatChatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function addDoctorRecommendations(doctors) {
    const messages = document.getElementById('chatbotMessages');
    doctors.forEach(doctor => {
        const card = document.createElement('article');
        card.className = 'chat-doctor-card';

        const heading = document.createElement('strong');
        heading.textContent = doctor.name;
        card.appendChild(heading);

        const specialty = document.createElement('p');
        specialty.textContent = doctor.specialty || 'Specialty not listed';
        card.appendChild(specialty);

        if (doctor.experience) {
            const experience = document.createElement('p');
            experience.textContent = `Experience: ${doctor.experience}`;
            card.appendChild(experience);
        }
        if (doctor.consultation_details) {
            const details = document.createElement('p');
            details.textContent = `Consultation: ${doctor.consultation_details}`;
            card.appendChild(details);
        }
        if (doctor.profile_photo && doctor.profile_photo.startsWith('/static/')) {
            const photo = document.createElement('img');
            photo.src = doctor.profile_photo;
            photo.alt = `${doctor.name} profile`;
            photo.className = 'chat-doctor-photo';
            card.prepend(photo);
        }

        if (!doctor.available_slots || doctor.available_slots.length === 0) {
            const noSlots = document.createElement('p');
            noSlots.className = 'muted';
            noSlots.textContent = 'No appointment times have been published by this doctor yet.';
            card.appendChild(noSlots);
        } else {
            const slotTitle = document.createElement('p');
            slotTitle.className = 'chat-slots-title';
            slotTitle.textContent = 'Available appointment times:';
            card.appendChild(slotTitle);
            doctor.available_slots.forEach(slot => {
                const book = document.createElement('button');
                book.type = 'button';
                book.className = 'chat-slot-button';
                book.textContent = formatChatDate(slot);
                book.addEventListener('click', () => bookChatAppointment(doctor, slot, book));
                card.appendChild(book);
            });
        }
        messages.appendChild(card);
    });
    messages.scrollTop = messages.scrollHeight;
}

function updateDashboardAppointments(doctor, slot, appointmentId) {
    const list = document.getElementById('appointmentsList');
    if (!list) return;
    const empty = list.querySelector('.muted');
    if (empty) list.replaceChildren();
    const item = document.createElement('div');
    item.className = 'appointment-item';
    const id = document.createElement('p');
    id.textContent = `Appointment #${appointmentId}`;
    const details = document.createElement('p');
    details.textContent = `${doctor.name} - ${doctor.specialty}`;
    const date = document.createElement('p');
    date.textContent = formatChatDate(slot);
    item.append(id, details, date);
    list.prepend(item);
}

async function bookChatAppointment(doctor, slot, button) {
    const when = formatChatDate(slot);
    if (!window.confirm(`Confirm an appointment with ${doctor.name} on ${when}?`)) return;
    button.disabled = true;
    try {
        const response = await fetch('/api/appointments', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
                doctor_id: doctor.id,
                appointment_date: slot,
                reason: 'Booked via TeleCare chatbot'
            })
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
            throw new Error(result.error || 'The appointment could not be booked.');
        }
        appendChatMessage(
            `Appointment confirmed with ${doctor.name} for ${when}. Appointment ID: ${result.appointment_id}.`,
            'bot'
        );
        updateDashboardAppointments(doctor, slot, result.appointment_id);
        button.textContent = 'Booked';
        button.classList.add('booked');
    } catch (error) {
        appendChatMessage(error.message || 'Booking failed. Please try again.', 'bot');
        button.disabled = false;
    }
}

function setChatStatus(message, isError) {
    const status = document.getElementById('chatbotStatus');
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('error', Boolean(isError));
}

function setChatSaveStatus(message, isError) {
    const status = document.getElementById('chatSaveStatus');
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('error', Boolean(isError));
}

async function readJsonResponse(response, fallbackMessage) {
    let result;
    try {
        result = await response.json();
    } catch (error) {
        throw new Error(fallbackMessage);
    }
    if (!response.ok) throw new Error(result.error || fallbackMessage);
    return result;
}

function formatConversationDate(value) {
    const date = new Date(value.replace(' ', 'T'));
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

async function loadSavedConversations(query = '') {
    const container = document.getElementById('chatConversationList');
    const empty = document.getElementById('chatHistoryEmpty');
    if (!container || !empty) return;
    try {
        const response = await fetch(`/api/chat/conversations?q=${encodeURIComponent(query)}`);
        const conversations = await readJsonResponse(response, 'Could not load saved conversations.');
        container.replaceChildren();
        conversations.forEach(conversation => {
            const item = document.createElement('article');
            item.className = 'chat-conversation-item';

            const open = document.createElement('button');
            open.type = 'button';
            open.className = 'chat-conversation-open';
            open.setAttribute('aria-label', `Open ${conversation.title}`);
            const title = document.createElement('strong');
            title.textContent = conversation.title;
            const date = document.createElement('span');
            date.textContent = `Updated ${formatConversationDate(conversation.updated_at)}`;
            open.append(title, date);
            open.addEventListener('click', () => loadSavedConversation(conversation.id));

            const actions = document.createElement('div');
            actions.className = 'chat-conversation-item-actions';
            const rename = document.createElement('button');
            rename.type = 'button';
            rename.textContent = 'Rename';
            rename.setAttribute('aria-label', `Rename ${conversation.title}`);
            rename.addEventListener('click', () => renameSavedConversation(conversation));
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.textContent = 'Delete';
            remove.setAttribute('aria-label', `Delete ${conversation.title}`);
            remove.addEventListener('click', () => deleteSavedConversation(conversation));
            actions.append(rename, remove);
            item.append(open, actions);
            container.appendChild(item);
        });
        empty.hidden = conversations.length > 0;
        if (conversations.length === 0) {
            empty.querySelector('strong').textContent = query
                ? 'No matching conversations'
                : 'No saved conversations';
            empty.querySelector('p').textContent = query
                ? 'Try another title or clear your search.'
                : 'Save a conversation only if you choose to keep it in your TeleCare account.';
        }
    } catch (error) {
        container.replaceChildren();
        empty.hidden = false;
        empty.querySelector('strong').textContent = 'History is unavailable';
        empty.querySelector('p').textContent = error.message || 'Could not load saved conversations.';
    }
}

function updateSavedConversationState(saved) {
    const state = document.getElementById('chatSessionState');
    const saveButton = document.getElementById('saveConversationButton');
    const privacyNote = document.getElementById('chatPrivacyNote');
    if (state) state.textContent = saved ? 'Saved · delete any time' : 'Not saved';
    if (saveButton) saveButton.hidden = saved;
    if (privacyNote) {
        privacyNote.textContent = saved
            ? 'Privacy: This conversation is saved to your patient account until you delete it. Your profile, appointments, and medical records are not included in the chat context.'
            : 'Privacy & safety: TeleCare offers general health information, not diagnosis or treatment. Please avoid sharing your name or contact details.';
    }
}

function createLoadOlderMessagesButton(cursor) {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'loadOlderMessages';
    button.className = 'chat-load-older';
    button.textContent = 'Load earlier messages';
    button.addEventListener('click', () => loadOlderMessages(cursor, button));
    return button;
}

async function loadSavedConversation(conversationId) {
    const messages = document.getElementById('chatbotMessages');
    if (currentConversationId === null && chatHistory.length > 0
            && !window.confirm('Opening a saved conversation will clear this page-only chat. Save it first if you want to keep it.')) {
        return;
    }
    setChatSaveStatus('', false);
    try {
        const response = await fetch(`/api/chat/conversations/${conversationId}`);
        const result = await readJsonResponse(response, 'Could not open this conversation.');
        currentConversationId = result.conversation.id;
        chatHistory.splice(
            0,
            chatHistory.length,
            ...result.messages.map(message => ({role: message.role, content: message.content}))
        );
        messages.replaceChildren();
        if (result.has_more) {
            messages.appendChild(createLoadOlderMessagesButton(result.next_before_id));
        }
        result.messages.forEach(message => {
            appendChatMessage(
                message.content,
                message.role === 'user' ? 'user' : 'bot',
                message.created_at
            );
        });
        if (result.messages.length === 0) {
            appendChatMessage('This saved conversation is ready. Tell me what you would like to discuss.', 'bot');
        }
        updateSavedConversationState(true);
        messages.scrollTop = messages.scrollHeight;
        setChatStatus('', false);
        await loadSavedConversations(document.getElementById('chatHistorySearch').value.trim());
    } catch (error) {
        setChatSaveStatus(error.message || 'Could not open this conversation.', true);
    }
}

async function loadOlderMessages(cursor, button) {
    const messages = document.getElementById('chatbotMessages');
    const oldHeight = messages.scrollHeight;
    const oldScrollTop = messages.scrollTop;
    button.disabled = true;
    try {
        const response = await fetch(
            `/api/chat/conversations/${currentConversationId}?before=${encodeURIComponent(cursor)}`
        );
        const result = await readJsonResponse(response, 'Could not load earlier messages.');
        button.remove();
        const firstMessage = messages.querySelector('.message');
        const olderHistory = result.messages.map(message => ({
            role: message.role,
            content: message.content
        }));
        result.messages.forEach(message => {
            const element = createChatMessage(
                message.content,
                message.role === 'user' ? 'user' : 'bot',
                message.created_at
            );
            messages.insertBefore(element, firstMessage);
        });
        chatHistory.splice(0, 0, ...olderHistory);
        if (result.has_more) messages.prepend(createLoadOlderMessagesButton(result.next_before_id));
        messages.scrollTop = oldScrollTop + messages.scrollHeight - oldHeight;
    } catch (error) {
        button.disabled = false;
        setChatSaveStatus(error.message || 'Could not load earlier messages.', true);
    }
}

async function renameSavedConversation(conversation) {
    const title = window.prompt('Rename this conversation', conversation.title);
    if (title === null) return;
    try {
        const response = await fetch(`/api/chat/conversations/${conversation.id}`, {
            method: 'PATCH',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({title})
        });
        await readJsonResponse(response, 'Could not rename this conversation.');
        setChatSaveStatus('Conversation renamed.', false);
        await loadSavedConversations(document.getElementById('chatHistorySearch').value.trim());
    } catch (error) {
        setChatSaveStatus(error.message || 'Could not rename this conversation.', true);
    }
}

async function deleteSavedConversation(conversation) {
    if (!window.confirm(`Delete "${conversation.title}" and all its saved messages? This cannot be undone.`)) {
        return;
    }
    try {
        const response = await fetch(`/api/chat/conversations/${conversation.id}`, {method: 'DELETE'});
        await readJsonResponse(response, 'Could not delete this conversation.');
        if (currentConversationId === conversation.id) startNewConversation();
        setChatSaveStatus('Conversation deleted.', false);
        await loadSavedConversations(document.getElementById('chatHistorySearch').value.trim());
    } catch (error) {
        setChatSaveStatus(error.message || 'Could not delete this conversation.', true);
    }
}

function openChatConsentDialog() {
    const dialog = document.getElementById('chatConsentDialog');
    const checkbox = document.getElementById('chatConsentCheckbox');
    checkbox.checked = false;
    document.getElementById('confirmSaveChat').disabled = true;
    dialog.hidden = false;
    checkbox.focus();
}

function closeChatConsentDialog() {
    document.getElementById('chatConsentDialog').hidden = true;
    document.getElementById('chatConsentCheckbox').checked = false;
    document.getElementById('confirmSaveChat').disabled = true;
    const saveButton = document.getElementById('saveConversationButton');
    if (saveButton.hidden) {
        document.getElementById('chatbotInput').focus();
    } else {
        saveButton.focus();
    }
}

async function saveCurrentConversation() {
    const saveButton = document.getElementById('confirmSaveChat');
    saveButton.disabled = true;
    setChatSaveStatus('Saving your opted-in conversation…', false);
    let conversationId = null;
    try {
        const createResponse = await fetch('/api/chat/conversations', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({consent: true})
        });
        const conversation = await readJsonResponse(
            createResponse,
            'Could not create a saved conversation.'
        );
        conversationId = conversation.id;
        for (let index = 0; index < chatHistory.length; index += 1) {
            const message = chatHistory[index];
            const response = await fetch(`/api/chat/conversations/${conversationId}/messages`, {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({messages: [message]})
            });
            await readJsonResponse(response, 'Could not save this conversation.');
        }
        currentConversationId = conversationId;
        updateSavedConversationState(true);
        closeChatConsentDialog();
        setChatSaveStatus('Conversation saved to your account. You can delete it from history at any time.', false);
        await loadSavedConversations(document.getElementById('chatHistorySearch').value.trim());
    } catch (error) {
        if (conversationId !== null) {
            try {
                const cleanup = await fetch(`/api/chat/conversations/${conversationId}`, {method: 'DELETE'});
                if (!cleanup.ok) {
                    setChatSaveStatus(
                        'Could not finish saving or clean up the partial copy. Check your history and delete it if present.',
                        true
                    );
                    return;
                }
            } catch (cleanupError) {
                setChatSaveStatus(
                    'Could not finish saving. Check your history; if a partial conversation appears, delete it there.',
                    true
                );
                return;
            }
        }
        setChatSaveStatus(error.message || 'Could not save this conversation.', true);
    } finally {
        saveButton.disabled = false;
    }
}

async function sendChatMessage(suggestedMessage) {
    const input = document.getElementById('chatbotInput');
    const button = document.getElementById('chatbotSend');
    const message = (suggestedMessage || (input && input.value) || '').trim();
    if (!input || !button || !message) return;

    appendChatMessage(message, 'user');
    chatHistory.push({role: 'user', content: message});
    input.value = '';
    button.disabled = true;
    input.disabled = true;
    const saveButton = document.getElementById('saveConversationButton');
    if (saveButton) saveButton.disabled = true;
    const clearButton = document.getElementById('clearChatButton');
    if (clearButton) clearButton.disabled = true;
    document.querySelectorAll('[data-chat-suggestion]').forEach(suggestion => {
        suggestion.disabled = true;
    });
    setChatStatus('', false);
    setChatSaveStatus('', false);

    const messages = document.getElementById('chatbotMessages');
    const typing = document.createElement('div');
    typing.className = 'message bot-message chatbot-typing';
    typing.textContent = 'TeleCare is responding…';
    typing.setAttribute('aria-label', 'Assistant is typing');
    messages.appendChild(typing);
    messages.scrollTop = messages.scrollHeight;
    let requestTimeout;
    const serviceMessages = {
        missing_api_key: 'The AI assistant is temporarily unavailable. Please contact support.',
        invalid_api_key: 'The AI assistant is temporarily unavailable. Please contact support.',
        permission_denied: 'The AI assistant is temporarily unavailable. Please contact support.',
        model_unavailable: 'The AI assistant is temporarily unavailable. Please contact support.',
        invalid_request: 'The assistant could not process this request. Please try again.',
        quota_exceeded: 'AI service is busy. Please try again later.',
        rate_limited: 'AI service is busy. Please try again later.',
        timeout: 'The AI request timed out. Please try again shortly.',
        network_error: 'AI connection is temporarily unavailable.',
        service_unavailable: 'The AI service is temporarily unavailable. Please try again shortly.',
        empty_response: 'Gemini returned an empty response. Please try again.',
        unhelpful_response: 'Gemini did not return a usable response. Please try again.'
    };

    try {
        if (typeof AbortController === 'undefined') {
            throw new Error('This browser cannot safely time out chat requests. Please update your browser.');
        }
        const controller = new AbortController();
        requestTimeout = window.setTimeout(() => controller.abort(), 30000);
        const payload = {message};
        if (currentConversationId !== null) {
            payload.conversation_id = currentConversationId;
        } else {
            payload.history = chatHistory.slice(0, -1).slice(-6);
        }
        const response = await fetch('/api/chatbot', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(payload),
            signal: controller.signal
        });
        const result = await readJsonResponse(response, 'TeleCare could not read the chat response. Please retry.');
        typing.remove();
        if (result.ai_available === false && !result.emergency
            && !(result.medical_info_available === false && result.response)) {
            throw new Error(result.error || serviceMessages[result.ai_status] || 'Gemini did not return a response.');
        }

        if (result.conversation_id !== null && result.conversation_id !== undefined) {
            currentConversationId = result.conversation_id;
        }
        appendChatMessage(result.response, 'bot');
        chatHistory.push({role: 'assistant', content: result.response});
        addMedicalSources(result.medical_sources);
        if (result.emergency) {
            setChatStatus('Emergency guidance: call 112 in India.', true);
        }
        if (result.doctors && result.doctors.length) {
            addDoctorRecommendations(result.doctors);
        } else if (!result.emergency && (result.doctor_request || result.doctor_recommended)) {
            appendChatMessage('No matching doctor is currently listed in the TeleCare directory.', 'bot');
        }
    } catch (error) {
        typing.remove();
        let errorMessage;
        if (error.name === 'AbortError') {
            errorMessage = 'The chat request timed out. Please try again.';
        } else if (error instanceof TypeError) {
            errorMessage = 'The TeleCare server could not be reached. Check the server URL and connection, then try again.';
        } else {
            errorMessage = error.message || 'The assistant could not respond. Please try again.';
        }
        appendChatMessage(errorMessage, 'bot');
        setChatStatus(errorMessage, true);
    } finally {
        if (requestTimeout !== undefined) window.clearTimeout(requestTimeout);
        button.disabled = false;
        input.disabled = false;
        if (saveButton) saveButton.disabled = false;
        if (clearButton) clearButton.disabled = false;
        document.querySelectorAll('[data-chat-suggestion]').forEach(suggestion => {
            suggestion.disabled = false;
        });
        input.focus();
        messages.scrollTop = messages.scrollHeight;
        if (currentConversationId !== null) {
            const search = document.getElementById('chatHistorySearch');
            await loadSavedConversations(search ? search.value.trim() : '');
        }
    }
}

function startNewConversation() {
    if (currentConversationId === null && chatHistory.length > 0
            && !window.confirm('Start a new conversation and clear this page-only chat? Save it first if you want to keep it.')) {
        return;
    }
    currentConversationId = null;
    chatHistory.length = 0;
    const messages = document.getElementById('chatbotMessages');
    messages.replaceChildren();
    appendChatMessage('Hello! Tell me what symptoms you are experiencing. I can share general information and help find a doctor.', 'bot');
    updateSavedConversationState(false);
    setChatSaveStatus('', false);
    setChatStatus('', false);
    const search = document.getElementById('chatHistorySearch');
    loadSavedConversations(search ? search.value.trim() : '');
}

window.addEventListener('DOMContentLoaded', () => {
    const input = document.getElementById('chatbotInput');
    const clearButton = document.getElementById('clearChatButton');
    const search = document.getElementById('chatHistorySearch');
    const saveButton = document.getElementById('saveConversationButton');
    const consentDialog = document.getElementById('chatConsentDialog');
    const consentCheckbox = document.getElementById('chatConsentCheckbox');
    const confirmSaveButton = document.getElementById('confirmSaveChat');
    document.querySelectorAll('#chatbotMessages .message').forEach(addMessageTimestamp);
    if (input) {
        input.addEventListener('keydown', event => {
            if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                sendChatMessage();
            }
        });
    }
    if (clearButton) clearButton.addEventListener('click', startNewConversation);
    if (search) {
        search.addEventListener('input', () => {
            window.clearTimeout(conversationSearchTimer);
            conversationSearchTimer = window.setTimeout(
                () => loadSavedConversations(search.value.trim()),
                200
            );
        });
    }
    if (saveButton) saveButton.addEventListener('click', openChatConsentDialog);
    if (consentCheckbox) {
        consentCheckbox.addEventListener('change', () => {
            if (confirmSaveButton) confirmSaveButton.disabled = !consentCheckbox.checked;
        });
    }
    if (confirmSaveButton) {
        confirmSaveButton.addEventListener('click', () => {
            if (consentCheckbox.checked) saveCurrentConversation();
        });
    }
    const cancelConsentButton = document.getElementById('cancelChatConsent');
    if (cancelConsentButton) cancelConsentButton.addEventListener('click', closeChatConsentDialog);
    if (consentDialog) {
        consentDialog.addEventListener('click', event => {
            if (event.target === consentDialog) closeChatConsentDialog();
        });
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && !consentDialog.hidden) closeChatConsentDialog();
        });
    }
    if (search) loadSavedConversations();
    document.querySelectorAll('[data-chat-suggestion]').forEach(button => {
        button.addEventListener('click', () => sendChatMessage(button.dataset.chatSuggestion));
    });
});
