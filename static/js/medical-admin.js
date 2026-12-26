(() => {
    const page = document.querySelector('.medical-admin-page');
    if (!page) return;

    const csrfToken = page.dataset.csrfToken;
    const form = document.getElementById('knowledgeEntryForm');
    const entryList = document.getElementById('knowledgeEntryList');
    const listStatus = document.getElementById('adminListStatus');
    const editorStatus = document.getElementById('adminEditorStatus');
    const entryType = document.getElementById('knowledgeEntryType');
    const category = document.getElementById('knowledgeCategory');
    const name = document.getElementById('knowledgeName');
    const sourceList = document.getElementById('knowledgeSources');
    const relatedEntries = document.getElementById('knowledgeRelatedEntries');
    const verifiedOn = document.getElementById('knowledgeVerifiedOn');
    const statusFilter = document.getElementById('knowledgeStatusFilter');
    const approveButton = document.getElementById('approveKnowledgeEntry');
    const rejectButton = document.getElementById('rejectKnowledgeEntry');
    const reviewState = document.getElementById('knowledgeReviewState');
    let activeEntryId = null;
    let activeStatus = '';

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    async function requestJson(url, options) {
        const response = await fetch(url, options || {});
        const payload = await response.json().catch(() => null);
        if (!response.ok) {
            throw new Error(payload && payload.error ? payload.error : 'The admin request failed.');
        }
        return payload;
    }

    function jsonOptions(method, body) {
        return {
            method,
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-Token': csrfToken
            },
            body: JSON.stringify(body)
        };
    }

    function setEntryTypeFields() {
        const medicine = entryType.value === 'medicine';
        document.getElementById('medicineKnowledgeFields').hidden = !medicine;
        document.getElementById('conditionKnowledgeFields').hidden = medicine;
    }

    function addSource(source) {
        const row = el('div', 'medical-source-editor');
        const fields = [
            ['organization', 'Organization', source && source.organization],
            ['title', 'Source title', source && source.title],
            ['url', 'HTTPS source URL', source && source.url],
            ['version', 'Version or revision', source && source.version],
            ['publication_date', 'Publication date/version details', source && source.publication_date],
            ['verified_on', 'Source checked on (YYYY-MM-DD)', source && source.verified_on],
            ['section', 'Relevant section(s)', source && source.section]
        ];
        fields.forEach(([key, label, value]) => {
            const control = el('input', '');
            control.type = 'text';
            control.dataset.sourceField = key;
            control.placeholder = label;
            control.maxLength = key === 'url' ? 1000 : 500;
            control.value = value || '';
            control.setAttribute('aria-label', label);
            row.appendChild(control);
        });
        const remove = el('button', 'btn btn-tertiary', 'Remove source');
        remove.type = 'button';
        remove.addEventListener('click', () => row.remove());
        row.appendChild(remove);
        sourceList.appendChild(row);
    }

    function clearEditor() {
        activeEntryId = null;
        activeStatus = '';
        form.reset();
        entryType.value = 'medicine';
        category.selectedIndex = 0;
        document.querySelectorAll('[data-knowledge-field]').forEach(field => {
            field.value = '';
        });
        sourceList.replaceChildren();
        addSource();
        relatedEntries.selectedIndex = -1;
        verifiedOn.value = '';
        document.getElementById('knowledgeEditorTitle').textContent = 'Create a draft entry';
        reviewState.textContent = 'Not saved';
        approveButton.disabled = true;
        rejectButton.disabled = true;
        editorStatus.textContent = '';
        setEntryTypeFields();
    }

    async function refreshRelatedEntries() {
        try {
            const entries = await requestJson('/api/medical-admin/entries');
            relatedEntries.replaceChildren();
            entries.forEach(entry => {
                const option = el('option', '', `${entry.name} (${entry.status})`);
                option.value = String(entry.id);
                relatedEntries.appendChild(option);
            });
        } catch (error) {
            editorStatus.textContent = error.message;
        }
    }

    async function refreshEntries() {
        listStatus.textContent = 'Loading entries…';
        entryList.replaceChildren();
        const params = new URLSearchParams();
        if (statusFilter.value) params.set('status', statusFilter.value);
        try {
            const entries = await requestJson(`/api/medical-admin/entries?${params.toString()}`);
            if (!entries.length) {
                listStatus.textContent = 'No entries match this review filter.';
                return;
            }
            listStatus.textContent = `${entries.length} entry/entries.`;
            entries.forEach(entry => {
                const button = el('button', 'medical-admin-entry-button');
                button.type = 'button';
                button.appendChild(el('strong', '', entry.name));
                const reviewText = entry.review_due ? ' · re-verification due' : '';
                button.appendChild(el('span', '', `${entry.entry_type} · ${entry.status}${reviewText} · ${entry.category}`));
                button.addEventListener('click', () => loadEntry(entry.id));
                entryList.appendChild(button);
            });
        } catch (error) {
            listStatus.textContent = error.message;
        }
    }

    async function loadEntry(id) {
        editorStatus.textContent = 'Loading entry…';
        try {
            const entry = await requestJson(`/api/medical-admin/entries/${encodeURIComponent(id)}`);
            activeEntryId = entry.id;
            activeStatus = entry.status;
            entryType.value = entry.entry_type;
            category.value = entry.category_slug;
            name.value = entry.name;
            document.querySelectorAll('[data-knowledge-field]').forEach(field => {
                field.value = entry[field.dataset.knowledgeField] || '';
            });
            sourceList.replaceChildren();
            (entry.sources || []).forEach(source => addSource(source));
            if (!entry.sources || !entry.sources.length) addSource();
            verifiedOn.value = entry.verified_on || '';
            const relatedIds = new Set((entry.related_entries || []).map(item => String(item.id)));
            Array.from(relatedEntries.options).forEach(option => {
                option.selected = relatedIds.has(option.value);
            });
            document.getElementById('knowledgeEditorTitle').textContent = `Edit: ${entry.name}`;
            reviewState.textContent = entry.review_due
                ? `${entry.status} · re-verification due`
                : entry.status;
            approveButton.disabled = entry.status === 'approved';
            rejectButton.disabled = entry.status === 'approved';
            editorStatus.textContent = entry.review_notes ? `Previous review: ${entry.review_notes}` : '';
            setEntryTypeFields();
        } catch (error) {
            editorStatus.textContent = error.message;
        }
    }

    function collectEntry() {
        const payload = {
            entry_type: entryType.value,
            category_slug: category.value,
            name: name.value.trim(),
            verified_on: verifiedOn.value,
            related_entry_ids: Array.from(relatedEntries.selectedOptions)
                .map(option => Number(option.value)),
            sources: Array.from(sourceList.querySelectorAll('.medical-source-editor'))
                .map(row => {
                    const source = {};
                    row.querySelectorAll('[data-source-field]').forEach(field => {
                        source[field.dataset.sourceField] = field.value.trim();
                    });
                    return source;
                })
                .filter(source => Object.values(source).some(Boolean))
        };
        document.querySelectorAll('[data-knowledge-field]').forEach(field => {
            payload[field.dataset.knowledgeField] = field.value.trim();
        });
        return payload;
    }

    async function saveEntry(event) {
        event.preventDefault();
        editorStatus.textContent = 'Saving as a draft…';
        try {
            const url = activeEntryId
                ? `/api/medical-admin/entries/${activeEntryId}`
                : '/api/medical-admin/entries';
            const saved = await requestJson(url, jsonOptions(activeEntryId ? 'PUT' : 'POST', collectEntry()));
            activeEntryId = saved.id;
            activeStatus = 'draft';
            reviewState.textContent = 'draft';
            approveButton.disabled = false;
            rejectButton.disabled = false;
            editorStatus.textContent = 'Saved as draft. It is not visible in the public library until approved.';
            await refreshEntries();
            await refreshRelatedEntries();
        } catch (error) {
            editorStatus.textContent = error.message;
        }
    }

    async function approveEntry() {
        if (!activeEntryId || activeStatus === 'approved') return;
        if (!verifiedOn.value) {
            editorStatus.textContent = 'Enter the date you verified the source information before approval.';
            verifiedOn.focus();
            return;
        }
        editorStatus.textContent = 'Approving reviewed entry…';
        try {
            await requestJson(
                `/api/medical-admin/entries/${activeEntryId}/approve`,
                jsonOptions('POST', {verified_on: verifiedOn.value})
            );
            activeStatus = 'approved';
            reviewState.textContent = 'approved';
            approveButton.disabled = true;
            rejectButton.disabled = true;
            editorStatus.textContent = 'Approved. The entry is now available in the public library and AI reference retrieval.';
            await refreshEntries();
            await refreshRelatedEntries();
        } catch (error) {
            editorStatus.textContent = error.message;
        }
    }

    async function rejectEntry() {
        if (!activeEntryId || activeStatus === 'approved') return;
        const reviewNotes = window.prompt('What needs review or correction?');
        if (!reviewNotes || !reviewNotes.trim()) return;
        editorStatus.textContent = 'Recording review notes…';
        try {
            await requestJson(
                `/api/medical-admin/entries/${activeEntryId}/reject`,
                jsonOptions('POST', {review_notes: reviewNotes.trim()})
            );
            activeStatus = 'rejected';
            reviewState.textContent = 'needs revision';
            approveButton.disabled = false;
            rejectButton.disabled = true;
            editorStatus.textContent = 'Revision request recorded. The entry is not public.';
            await refreshEntries();
            await refreshRelatedEntries();
        } catch (error) {
            editorStatus.textContent = error.message;
        }
    }

    document.getElementById('newKnowledgeEntry').addEventListener('click', clearEditor);
    document.getElementById('addKnowledgeSource').addEventListener('click', () => addSource());
    document.getElementById('knowledgeEntryType').addEventListener('change', setEntryTypeFields);
    document.getElementById('knowledgeStatusFilter').addEventListener('change', refreshEntries);
    document.getElementById('approveKnowledgeEntry').addEventListener('click', approveEntry);
    document.getElementById('rejectKnowledgeEntry').addEventListener('click', rejectEntry);
    form.addEventListener('submit', saveEntry);
    addSource();
    setEntryTypeFields();
    refreshEntries();
    refreshRelatedEntries();
})();
