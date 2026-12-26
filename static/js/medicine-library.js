(() => {
    const form = document.getElementById('medicineSearchForm');
    if (!form) return;

    const searchInput = document.getElementById('medicineSearchInput');
    const typeFilter = document.getElementById('medicineTypeFilter');
    const categoryFilter = document.getElementById('medicineCategoryFilter');
    const resultsContainer = document.getElementById('medicineResults');
    const detailsContainer = document.getElementById('medicineEntryDetails');
    const searchStatus = document.getElementById('medicineSearchStatus');
    const compareSelect = document.getElementById('medicineCompareSelect');
    const compareStatus = document.getElementById('medicineCompareStatus');
    const compareResults = document.getElementById('medicineCompareResults');

    function element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function addTextField(container, label, value) {
        const section = element('section', 'medicine-detail-field');
        section.appendChild(element('h3', '', label));
        section.appendChild(element('p', '', value || 'No reviewed information entered for this field.'));
        container.appendChild(section);
    }

    function addSourceLinks(container, sources) {
        const section = element('section', 'medicine-source-list');
        section.appendChild(element('h3', '', 'Sources'));
        if (!sources.length) {
            section.appendChild(element('p', 'muted', 'No source references are available for this entry.'));
        } else {
            const list = element('ul', '');
            sources.forEach(source => {
                const item = element('li', '');
                const link = element('a', '', `${source.organization}: ${source.title}`);
                link.href = source.url;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                item.appendChild(link);
                const metadata = [source.version, source.publication_date, source.verified_on
                    ? `Verified ${source.verified_on}` : ''].filter(Boolean).join(' · ');
                if (metadata) item.appendChild(element('small', '', metadata));
                if (source.section) item.appendChild(element('small', '', `Relevant sections: ${source.section}`));
                list.appendChild(item);
            });
            section.appendChild(list);
        }
        container.appendChild(section);
    }

    function renderDetails(entry) {
        const panel = element('article', 'medicine-detail-panel');
        const header = element('header', 'medicine-detail-heading');
        header.appendChild(element('p', 'eyebrow', entry.entry_type === 'medicine' ? 'Medicine information' : 'Condition information'));
        header.appendChild(element('h2', '', entry.name));
        header.appendChild(element('p', 'medicine-category-label', `${entry.category} · Information last verified ${entry.verified_on || 'date not recorded'}`));
        panel.appendChild(header);

        const fields = entry.entry_type === 'medicine'
            ? [
                ['Generic name', entry.generic_name],
                ['Brand names', entry.brand_names],
                ['Drug class', entry.drug_class],
                ['Common approved uses', entry.common_uses],
                ['How it works', entry.mechanism],
                ['Common side effects', entry.common_side_effects],
                ['Serious adverse effects', entry.serious_adverse_effects],
                ['Contraindications and precautions', entry.contraindications],
                ['Interactions', entry.interactions],
                ['Pregnancy and breastfeeding', entry.pregnancy_breastfeeding],
                ['Age-related restrictions', entry.age_restrictions],
                ['Prescription classification', entry.prescription_classification]
            ]
            : [
                ['Common symptoms', entry.symptoms],
                ['General explanation', entry.explanation],
                ['Possible treatment categories', entry.treatment_categories],
                ['Commonly used medicines', entry.commonly_used_medicines],
                ['Non-medication management', entry.non_medication_management],
                ['When to consult a professional', entry.when_to_consult],
                ['Emergency warning signs', entry.emergency_warning_signs]
            ];
        const grid = element('div', 'medicine-detail-grid');
        fields.forEach(([label, value]) => addTextField(grid, label, value));
        panel.appendChild(grid);

        if (entry.related_entries && entry.related_entries.length) {
            const related = element('section', 'medicine-related-list');
            related.appendChild(element('h3', '', 'Related reviewed entries'));
            const list = element('ul', '');
            entry.related_entries.forEach(item => {
                const li = element('li', '');
                const button = element('button', 'medicine-related-button', item.name);
                button.type = 'button';
                button.addEventListener('click', () => loadEntry(item.id));
                li.appendChild(button);
                list.appendChild(li);
            });
            related.appendChild(list);
            panel.appendChild(related);
        }
        addSourceLinks(panel, entry.sources || []);
        detailsContainer.replaceChildren(panel);
    }

    function renderResults(entries) {
        resultsContainer.replaceChildren();

        if (!entries.length) {
            detailsContainer.replaceChildren();
            resultsContainer.appendChild(element(
                'p',
                'medicine-empty-state',
                'No approved entry matched. Try a generic name, brand name, condition, or broader search.'
            ));
            return;
        }

        const list = element('div', 'medicine-result-list');
        entries.forEach(entry => {
            const card = element('article', 'medicine-result-card');
            card.appendChild(element('span', 'knowledge-review-badge', entry.entry_type));
            card.appendChild(element('h3', '', entry.name));
            card.appendChild(element('p', 'medicine-category-label', entry.category));
            const summary = entry.entry_type === 'medicine'
                ? (entry.common_uses || entry.drug_class)
                : (entry.explanation || entry.symptoms);
            if (summary) card.appendChild(element('p', '', summary));
            if (entry.brand_names) card.appendChild(element('p', 'muted', `Source-listed names: ${entry.brand_names}`));
            card.appendChild(element('small', 'medicine-source-count',
                `${(entry.sources || []).length} source reference(s) · verified ${entry.verified_on || 'date not recorded'}`));
            const open = element('button', 'btn btn-secondary', 'View reviewed information');
            open.type = 'button';
            open.addEventListener('click', () => loadEntry(entry.id));
            card.appendChild(open);
            list.appendChild(card);
        });
        resultsContainer.appendChild(list);
        loadEntry(entries[0].id);
    }

    async function readJson(response) {
        const payload = await response.json().catch(() => null);
        if (!response.ok) {
            throw new Error(payload && payload.error ? payload.error : 'The library request failed.');
        }
        return payload;
    }

    async function loadEntry(id) {
        searchStatus.textContent = 'Loading reviewed details…';
        try {
            const entry = await readJson(await fetch(`/api/medicine-library/entries/${encodeURIComponent(id)}`));
            renderDetails(entry);
            searchStatus.textContent = '';
        } catch (error) {
            searchStatus.textContent = error.message;
        }
    }

    async function search() {
        searchStatus.textContent = 'Searching reviewed entries…';
        resultsContainer.replaceChildren();
        detailsContainer.replaceChildren();
        const params = new URLSearchParams();
        if (searchInput.value.trim()) params.set('q', searchInput.value.trim());
        if (typeFilter.value) params.set('type', typeFilter.value);
        if (categoryFilter.value) params.set('category', categoryFilter.value);
        try {
            const entries = await readJson(await fetch(`/api/medicine-library/search?${params.toString()}`));
            renderResults(entries);
            searchStatus.textContent = `${entries.length} reviewed entr${entries.length === 1 ? 'y' : 'ies'} found.`;
        } catch (error) {
            searchStatus.textContent = error.message;
        }
    }

    async function loadComparisonChoices() {
        try {
            const params = new URLSearchParams({type: 'medicine'});
            const entries = await readJson(await fetch(`/api/medicine-library/search?${params.toString()}`));
            compareSelect.replaceChildren();
            entries.forEach(entry => {
                const option = element('option', '', entry.name);
                option.value = String(entry.id);
                compareSelect.appendChild(option);
            });
        } catch (error) {
            compareStatus.textContent = error.message;
        }
    }

    async function compare() {
        const ids = Array.from(compareSelect.selectedOptions).map(option => option.value);
        compareStatus.textContent = 'Loading comparison…';
        compareResults.replaceChildren();
        if (ids.length < 2 || ids.length > 4) {
            compareStatus.textContent = 'Select between 2 and 4 medicines to compare.';
            return;
        }
        try {
            const params = new URLSearchParams({ids: ids.join(',')});
            const entries = await readJson(await fetch(`/api/medicine-library/compare?${params.toString()}`));
            const table = element('table', 'medicine-comparison-table');
            const header = element('thead', '');
            const headerRow = element('tr', '');
            headerRow.appendChild(element('th', '', 'Information'));
            entries.forEach(entry => headerRow.appendChild(element('th', '', entry.name)));
            header.appendChild(headerRow);
            table.appendChild(header);
            const body = element('tbody', '');
            [
                ['Generic name', 'generic_name'],
                ['Brand names', 'brand_names'],
                ['Drug class', 'drug_class'],
                ['Common uses', 'common_uses'],
                ['Mechanism', 'mechanism'],
                ['Common side effects', 'common_side_effects'],
                ['Serious adverse effects', 'serious_adverse_effects'],
                ['Contraindications', 'contraindications'],
                ['Interactions', 'interactions'],
                ['Pregnancy and breastfeeding', 'pregnancy_breastfeeding'],
                ['Age-related restrictions', 'age_restrictions'],
                ['Prescription classification', 'prescription_classification']
            ].forEach(([label, field]) => {
                const row = element('tr', '');
                row.appendChild(element('th', '', label));
                entries.forEach(entry => row.appendChild(element(
                    'td',
                    '',
                    entry[field] || 'No reviewed information entered.'
                )));
                body.appendChild(row);
            });
            table.appendChild(body);
            compareResults.appendChild(table);
            const references = element('p', 'medicine-compare-sources');
            references.textContent = 'Source references are listed in each medicine detail panel. Comparison is educational only.';
            compareResults.appendChild(references);
            compareStatus.textContent = 'Comparison loaded.';
        } catch (error) {
            compareStatus.textContent = error.message;
        }
    }

    form.addEventListener('submit', event => {
        event.preventDefault();
        search();
    });
    typeFilter.addEventListener('change', search);
    categoryFilter.addEventListener('change', search);
    document.getElementById('compareMedicinesButton').addEventListener('click', compare);
    search();
    loadComparisonChoices();
})();
