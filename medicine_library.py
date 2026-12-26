import re
import secrets
import sqlite3
from datetime import date, timedelta
from urllib.parse import urlparse

import click
from flask import Blueprint, jsonify, redirect, render_template, request, session, url_for
from werkzeug.security import check_password_hash, generate_password_hash


MEDICAL_CATEGORIES = (
    ('fever-infections', 'Fever and infections'),
    ('respiratory', 'Respiratory conditions'),
    ('cardiovascular', 'Cardiovascular diseases'),
    ('diabetes-endocrine', 'Diabetes and endocrine conditions'),
    ('gastrointestinal', 'Gastrointestinal conditions'),
    ('neurological', 'Neurological conditions'),
    ('dermatological', 'Dermatological conditions'),
    ('musculoskeletal', 'Musculoskeletal conditions'),
    ('eye-ent', 'Eye and ENT conditions'),
    ('mental-health', 'Mental health conditions'),
    ('womens-health', "Women's health"),
    ('childrens-health', "Children's health"),
    ('kidney-urinary', 'Kidney and urinary conditions'),
)

ENTRY_FIELDS = (
    'generic_name', 'brand_names', 'drug_class', 'common_uses', 'mechanism',
    'common_side_effects', 'serious_adverse_effects', 'contraindications',
    'interactions', 'pregnancy_breastfeeding', 'age_restrictions',
    'prescription_classification', 'symptoms', 'explanation',
    'treatment_categories', 'commonly_used_medicines',
    'non_medication_management', 'when_to_consult', 'emergency_warning_signs',
    'related_terms',
)

SEED_VERIFIED_ON = '2026-12-22'

SEED_ENTRIES = (
    {
        'entry_type': 'medicine',
        'name': 'Paracetamol (acetaminophen)',
        'category': 'fever-infections',
        'generic_name': 'Paracetamol; also called acetaminophen in the cited U.S. source',
        'brand_names': 'Tylenol; Feverall (U.S. source-listed names; availability varies by country)',
        'drug_class': 'Analgesic (pain reliever) and antipyretic (fever reducer)',
        'common_uses': 'The cited source describes use for mild to moderate pain and fever.',
        'mechanism': 'The cited source describes it as changing how the body senses pain and cooling the body.',
        'common_side_effects': '',
        'serious_adverse_effects': (
            'Taking too much can cause serious liver damage. The source also lists serious allergic or '
            'skin reactions and symptoms that may indicate liver injury.'
        ),
        'contraindications': (
            'The source advises not using it in a person with a known allergy to the medicine or its ingredients. '
            'Liver disease and regular heavy alcohol use require clinician advice; this is not a complete list.'
        ),
        'interactions': (
            'The source warns that using more than one product containing acetaminophen can cause an overdose. '
            'It advises discussing other medicines, supplements, and herbal products with a clinician or pharmacist.'
        ),
        'pregnancy_breastfeeding': (
            'The source advises discussing pregnancy or breastfeeding with a clinician. Its 2025 pregnancy notice '
            'describes an association reported in some studies and says causation has not been established.'
        ),
        'age_restrictions': (
            'Use an age-appropriate product and follow its label. The source cautions against giving children '
            'adult products and notes that some combination cough/cold products are not for children under 2.'
        ),
        'prescription_classification': (
            'The cited U.S. source says it is available without a prescription there; legal status and products '
            'vary by country.'
        ),
        'related_terms': 'fever; pain',
        'sources': [{
            'organization': 'U.S. National Library of Medicine (MedlinePlus)',
            'title': 'Acetaminophen: MedlinePlus Drug Information',
            'url': 'https://medlineplus.gov/druginfo/meds/a681004.html',
            'version': 'Last revised 2025-10-15',
            'publication_date': '2025-10-15',
            'verified_on': SEED_VERIFIED_ON,
            'section': 'Why prescribed; warnings; precautions; side effects; pregnancy notice',
        }],
    },
    {
        'entry_type': 'medicine',
        'name': 'Metformin',
        'category': 'diabetes-endocrine',
        'generic_name': 'Metformin',
        'brand_names': 'Glumetza (U.S. source-listed; local availability not verified)',
        'drug_class': 'Biguanide',
        'common_uses': 'The cited source describes use to help control blood glucose in type 2 diabetes; it is not used for type 1 diabetes.',
        'mechanism': (
            'The source says it decreases glucose absorbed from food and glucose made by the liver, and increases '
            'the body’s response to insulin.'
        ),
        'common_side_effects': (
            'The source lists diarrhea, nausea, stomach discomfort, gas, indigestion, constipation, low energy or '
            'weakness, taste change, headache, flushing, nail changes, muscle pain, and rash.'
        ),
        'serious_adverse_effects': (
            'The source warns of rare, potentially life-threatening lactic acidosis and lists chest pain as a '
            'serious symptom. Suspected serious reactions need urgent medical assessment.'
        ),
        'contraindications': (
            'The source says kidney disease may mean a person should not take it, and identifies important health '
            'conditions requiring clinician review. This is not a complete contraindication list.'
        ),
        'interactions': (
            'The source warns that some other medicines can increase lactic-acidosis risk and advises sharing all '
            'prescription, nonprescription, vitamin, supplement, and herbal products with a clinician or pharmacist.'
        ),
        'pregnancy_breastfeeding': (
            'The source advises contacting a clinician about pregnancy, plans for pregnancy, or breastfeeding; '
            'this library does not determine whether treatment should be used or changed.'
        ),
        'age_restrictions': (
            'The source identifies age over 65 among factors that need clinician review because of lactic-acidosis '
            'risk. Individual suitability requires a prescriber.'
        ),
        'prescription_classification': 'Prescription treatment; follow the prescriber’s directions. Local rules vary.',
        'related_terms': 'type 2 diabetes; blood glucose',
        'sources': [{
            'organization': 'U.S. National Library of Medicine (MedlinePlus)',
            'title': 'Metformin: MedlinePlus Drug Information',
            'url': 'https://medlineplus.gov/druginfo/meds/a696005.html',
            'version': 'Online drug information page; accessed 2026-12-22',
            'publication_date': '',
            'verified_on': SEED_VERIFIED_ON,
            'section': 'Why prescribed; important warning; precautions; side effects',
        }],
    },
    {
        'entry_type': 'condition',
        'name': 'Common cold',
        'category': 'respiratory',
        'symptoms': 'The source lists sneezing, nasal congestion or runny nose, sore throat, cough, and headache.',
        'explanation': (
            'A mild infection of the upper respiratory tract. The source says more than 200 viruses can cause a '
            'cold and rhinoviruses are the most common.'
        ),
        'treatment_categories': (
            'There is no cure described in the source. It discusses symptom-relief approaches; antibiotics do not '
            'help a viral cold.'
        ),
        'non_medication_management': (
            'The source lists rest, fluids, a clean humidifier or cool-mist vaporizer, warm salt-water gargling, '
            'and saline nose drops or sprays.'
        ),
        'when_to_consult': (
            'Contact a health professional for trouble or fast breathing, dehydration, fever lasting over 4 days, '
            'symptoms lasting over 10 days without improvement, symptoms that improve then return or worsen, or '
            'worsening chronic conditions.'
        ),
        'emergency_warning_signs': 'Trouble breathing is a warning sign; seek urgent care rather than waiting for chat.',
        'related_terms': 'cough; sore throat; fever; paracetamol',
        'sources': [{
            'organization': 'U.S. National Library of Medicine (MedlinePlus)',
            'title': 'Common Cold',
            'url': 'https://medlineplus.gov/commoncold.html',
            'version': 'Online health topic; accessed 2026-12-22',
            'publication_date': '',
            'verified_on': SEED_VERIFIED_ON,
            'section': 'Summary; symptoms; treatments; when to contact a provider',
        }],
    },
    {
        'entry_type': 'condition',
        'name': 'Type 2 diabetes',
        'category': 'diabetes-endocrine',
        'symptoms': (
            'Possible symptoms listed by the source include increased thirst or hunger, frequent urination, '
            'fatigue, blurry vision, tingling in hands or feet, sores that do not heal, and unexplained weight loss. '
            'Some people may have no obvious symptoms.'
        ),
        'explanation': (
            'A condition in which the body does not respond well to insulin, making it harder for cells to take up '
            'enough glucose from blood. Diagnosis requires health-professional assessment and blood tests.'
        ),
        'treatment_categories': (
            'The source describes glucose management, lifestyle changes, and diabetes medicines for some people. '
            'Specific treatment depends on clinical assessment.'
        ),
        'commonly_used_medicines': (
            'Metformin is one medicine whose cited drug information describes use for type 2 diabetes. This is '
            'educational information, not a recommendation or a complete list of treatment options.'
        ),
        'non_medication_management': (
            'The source discusses healthy eating, maintaining a healthy weight, and regular physical activity '
            'as possible parts of type 2 diabetes management.'
        ),
        'when_to_consult': (
            'A health professional evaluates symptoms and blood-glucose tests and helps determine an individual '
            'management plan.'
        ),
        'related_terms': 'metformin; blood glucose',
        'sources': [{
            'organization': 'U.S. National Library of Medicine (MedlinePlus)',
            'title': 'Diabetes',
            'url': 'https://medlineplus.gov/diabetes.html',
            'version': 'Online health topic; accessed 2026-12-22',
            'publication_date': '',
            'verified_on': SEED_VERIFIED_ON,
            'section': 'Summary; symptoms; diagnosis; treatments',
        }],
    },
    {
        'entry_type': 'condition',
        'name': 'Asthma',
        'category': 'respiratory',
        'symptoms': 'The source lists chest tightness, coughing, shortness of breath, and wheezing.',
        'explanation': (
            'A long-term lung disease in which airways can become inflamed and narrowed. Symptoms can range from '
            'mild to severe and may worsen in an attack.'
        ),
        'treatment_categories': (
            'The source describes clinician-developed plans that can include trigger avoidance, short-term relief '
            'medicines, and daily control medicines. This entry does not select a treatment for an individual.'
        ),
        'when_to_consult': 'A health professional assesses symptoms and creates or adjusts an asthma plan.',
        'emergency_warning_signs': (
            'The source says a severe attack not relieved by short-term relief medicine needs emergency care. '
            'Severe breathing difficulty should not wait for chat.'
        ),
        'related_terms': 'cough; breathing; respiratory',
        'sources': [{
            'organization': 'U.S. National Library of Medicine (MedlinePlus)',
            'title': 'Asthma',
            'url': 'https://medlineplus.gov/asthma.html',
            'version': 'Online health topic; accessed 2026-12-22',
            'publication_date': '',
            'verified_on': SEED_VERIFIED_ON,
            'section': 'Summary; symptoms; treatments; severe attacks',
        }],
    },
    {
        'entry_type': 'condition',
        'name': 'Fever',
        'category': 'fever-infections',
        'symptoms': 'A body temperature higher than a person’s usual normal temperature.',
        'explanation': 'Fever is a sign, not a disease; infections cause most fevers, but there are other causes.',
        'treatment_categories': (
            'Treatment depends on the cause. The source says a health professional may recommend an over-the-counter '
            'medicine for a very high fever; this library does not select a medicine for an individual.'
        ),
        'non_medication_management': 'The source notes that drinking enough liquids helps prevent dehydration.',
        'related_terms': 'temperature; infection; jwaram; జ్వరం',
        'sources': [{
            'organization': 'U.S. National Library of Medicine (MedlinePlus)',
            'title': 'Fever',
            'url': 'https://medlineplus.gov/fever.html',
            'version': 'Online health topic; accessed 2026-12-22',
            'publication_date': '',
            'verified_on': SEED_VERIFIED_ON,
            'section': 'Summary',
        }],
    },
    {
        'entry_type': 'condition',
        'name': 'High blood pressure',
        'category': 'cardiovascular',
        'symptoms': 'High blood pressure usually has no symptoms.',
        'explanation': (
            'Blood pressure is the force of blood pushing against artery walls. Diagnosis requires blood-pressure '
            'checks; the cited source describes using multiple readings at separate appointments.'
        ),
        'treatment_categories': (
            'The source describes heart-healthy lifestyle changes and medicines as treatment categories. '
            'A health professional develops an individual treatment plan.'
        ),
        'non_medication_management': 'Heart-healthy eating and exercise are listed as possible lifestyle changes.',
        'when_to_consult': 'Regular blood-pressure checks with a health professional are needed because symptoms may be absent.',
        'related_terms': 'hypertension; blood pressure; heart',
        'sources': [{
            'organization': 'U.S. National Library of Medicine (MedlinePlus)',
            'title': 'High Blood Pressure',
            'url': 'https://medlineplus.gov/highbloodpressure.html',
            'version': 'Online health topic; accessed 2026-12-22',
            'publication_date': '',
            'verified_on': SEED_VERIFIED_ON,
            'section': 'Summary; diagnosis; treatments',
        }],
    },
    {
        'entry_type': 'condition',
        'name': 'Gastroesophageal reflux disease (GERD)',
        'category': 'gastrointestinal',
        'symptoms': 'Heartburn, acid or food taste in the mouth, dry cough or hoarse voice, and trouble swallowing may occur.',
        'explanation': (
            'GERD is a long-lasting condition where stomach contents move back into the esophagus and can irritate '
            'its lining. Occasional reflux is common and does not by itself establish GERD.'
        ),
        'treatment_categories': (
            'The source describes lifestyle changes and medicines; surgery is needed in rare cases. '
            'Treatment decisions belong with a health professional.'
        ),
        'non_medication_management': (
            'The source lists smaller meals, avoiding lying down for 2–3 hours after eating, avoiding individual '
            'trigger foods, raising the head of the bed, and quitting smoking.'
        ),
        'when_to_consult': 'A health professional can assess persistent or troublesome symptoms and determine whether testing is needed.',
        'emergency_warning_signs': (
            'Chest pain with shortness of breath, or pain in the jaw or arm, needs immediate medical help because '
            'the source notes these may signal a heart problem.'
        ),
        'related_terms': 'reflux; heartburn; stomach; acid',
        'sources': [{
            'organization': 'U.S. National Library of Medicine (MedlinePlus)',
            'title': 'GERD',
            'url': 'https://medlineplus.gov/gerd.html',
            'version': 'Online health topic; accessed 2026-12-22',
            'publication_date': '',
            'verified_on': SEED_VERIFIED_ON,
            'section': 'Summary; symptoms; diagnosis; treatment',
        }],
    },
    {
        'entry_type': 'condition',
        'name': 'Headache',
        'category': 'neurological',
        'symptoms': 'Headache is pain; the cited source describes tension headaches as the most common type.',
        'explanation': (
            'Headaches have different types and possible causes. A symptom description alone cannot identify '
            'the cause or establish a diagnosis.'
        ),
        'treatment_categories': (
            'The source discusses lifestyle changes, relaxation, and pain-reliever categories; it does not determine '
            'which approach is appropriate for an individual.'
        ),
        'when_to_consult': 'Tell a health professional about sudden, severe headaches.',
        'emergency_warning_signs': (
            'Get medical help right away for headache after a head injury, or headache with stiff neck, fever, '
            'confusion, loss of consciousness, or eye or ear pain.'
        ),
        'related_terms': 'head pain; talanoppi; తలనొప్పి',
        'sources': [{
            'organization': 'U.S. National Library of Medicine (MedlinePlus)',
            'title': 'Headache',
            'url': 'https://medlineplus.gov/headache.html',
            'version': 'Online health topic; accessed 2026-12-22',
            'publication_date': '',
            'verified_on': SEED_VERIFIED_ON,
            'section': 'Summary; urgent warning signs',
        }],
    },
    {
        'entry_type': 'condition',
        'name': 'Eczema (atopic dermatitis)',
        'category': 'dermatological',
        'symptoms': 'Many types cause dry, itchy skin and rashes; scratching can worsen redness, swelling, and itching.',
        'explanation': (
            'Eczema is a term for several kinds of skin swelling, also called dermatitis. It is not contagious; '
            'its cause is not fully known.'
        ),
        'treatment_categories': (
            'The source lists medicines, skin creams, light therapy, and skin care as possible treatment categories; '
            'a clinician should guide individual treatment.'
        ),
        'non_medication_management': (
            'The source discusses avoiding personal irritants, stress, and allergens that may worsen some types.'
        ),
        'related_terms': 'dermatitis; itchy skin; rash; skin',
        'sources': [{
            'organization': 'U.S. National Library of Medicine (MedlinePlus)',
            'title': 'Eczema',
            'url': 'https://medlineplus.gov/eczema.html',
            'version': 'Online health topic; accessed 2026-12-22',
            'publication_date': '',
            'verified_on': SEED_VERIFIED_ON,
            'section': 'Summary; treatments',
        }],
    },
    {
        'entry_type': 'condition',
        'name': 'Back pain',
        'category': 'musculoskeletal',
        'symptoms': 'Pain can range from a dull, constant ache to sudden, sharp pain.',
        'explanation': (
            'The source describes acute back pain as lasting days to weeks and chronic back pain as lasting more '
            'than three months. This entry does not identify a cause for any individual.'
        ),
        'treatment_categories': (
            'Treatment depends on the type and cause and may include hot or cold packs, exercise, medicines, '
            'injections, other therapies, or sometimes surgery.'
        ),
        'when_to_consult': (
            'Contact a health professional if pain is severe, does not improve after three days, or follows an injury.'
        ),
        'related_terms': 'backache; lumbago; body pain; back pain',
        'sources': [{
            'organization': 'U.S. National Library of Medicine (MedlinePlus)',
            'title': 'Back Pain',
            'url': 'https://medlineplus.gov/backpain.html',
            'version': 'Online health topic; accessed 2026-12-22',
            'publication_date': '',
            'verified_on': SEED_VERIFIED_ON,
            'section': 'Summary; when to call a health care provider; treatments',
        }],
    },
    {
        'entry_type': 'condition',
        'name': 'Sore throat',
        'category': 'eye-ent',
        'symptoms': 'Throat pain or irritation can occur for several different reasons.',
        'explanation': (
            'Colds and flu often cause sore throats; the source also lists allergies, mononucleosis, smoking, '
            'strep throat, and tonsillitis as possible causes.'
        ),
        'treatment_categories': (
            'Treatment depends on the cause. The source describes lozenges, liquids, and gargling as ways that may '
            'ease pain; a symptom alone does not determine whether medicine is needed.'
        ),
        'related_terms': 'pharyngitis; throat pain; గొంతు నొప్పి',
        'sources': [{
            'organization': 'U.S. National Library of Medicine (MedlinePlus)',
            'title': 'Sore Throat',
            'url': 'https://medlineplus.gov/sorethroat.html',
            'version': 'Online health topic; accessed 2026-12-22',
            'publication_date': '',
            'verified_on': SEED_VERIFIED_ON,
            'section': 'Summary; causes; treatments',
        }],
    },
    {
        'entry_type': 'condition',
        'name': 'Anxiety',
        'category': 'mental-health',
        'symptoms': (
            'The source describes possible fear, dread, uneasiness, sweating, restlessness, tension, and a rapid '
            'heartbeat. Anxiety disorders can include persistent thoughts and physical or behavioral symptoms.'
        ),
        'explanation': (
            'Anxiety can be a normal response to stress. Anxiety disorders involve fear that does not go away, '
            'may worsen, and can interfere with daily activities.'
        ),
        'treatment_categories': (
            'The source lists psychotherapy, medicines, or both as treatment categories. This library does not '
            'recommend a specific therapy or medicine.'
        ),
        'when_to_consult': (
            'A health professional evaluates symptoms and history; a mental health professional may be involved.'
        ),
        'related_terms': 'worry; panic; stress; mental health',
        'sources': [{
            'organization': 'U.S. National Library of Medicine (MedlinePlus)',
            'title': 'Anxiety',
            'url': 'https://medlineplus.gov/anxiety.html',
            'version': 'Online health topic; accessed 2026-12-22',
            'publication_date': '',
            'verified_on': SEED_VERIFIED_ON,
            'section': 'Summary; symptoms; diagnosis; treatments',
        }],
    },
    {
        'entry_type': 'condition',
        'name': 'Polycystic ovary syndrome (PCOS)',
        'category': 'womens-health',
        'symptoms': (
            'Possible symptoms in the source include irregular or missed periods, excess facial or body hair, '
            'weight changes, severe acne, oily skin, darkened thick skin patches, and infertility. Symptoms vary.'
        ),
        'explanation': (
            'PCOS is a hormonal disorder affecting the ovaries and other parts of the body. The source describes '
            'irregular or absent ovulation, higher androgen levels, and ovarian growths as features that may occur.'
        ),
        'when_to_consult': (
            'A health professional assesses symptoms and determines whether evaluation for PCOS or related conditions is needed.'
        ),
        'related_terms': 'hormones; irregular periods; ovaries; fertility',
        'sources': [{
            'organization': 'U.S. National Library of Medicine (MedlinePlus)',
            'title': 'Polycystic Ovary Syndrome',
            'url': 'https://medlineplus.gov/polycysticovarysyndrome.html',
            'version': 'Online health topic; accessed 2026-12-22',
            'publication_date': '',
            'verified_on': SEED_VERIFIED_ON,
            'section': 'Summary; symptoms',
        }],
    },
    {
        'entry_type': 'condition',
        'name': 'Middle ear infection',
        'category': 'childrens-health',
        'symptoms': (
            'In young children who cannot describe ear pain, the source lists ear tugging, increased crying, '
            'ear drainage, sleep trouble, balance difficulties, and hearing problems.'
        ),
        'explanation': (
            'A middle ear infection (otitis media) can involve fluid and mucus blocking the tubes in the ear, '
            'which can affect hearing. Adults can also get ear infections.'
        ),
        'treatment_categories': (
            'The source says many infections resolve on their own; a health professional may recommend pain relief. '
            'Severe infections and infections in young babies may require antibiotics.'
        ),
        'when_to_consult': (
            'A health professional diagnoses an ear infection by examining the ear. Seek assessment for suspected '
            'infection, particularly in a young baby.'
        ),
        'related_terms': 'otitis media; ear pain; children; hearing',
        'sources': [{
            'organization': 'U.S. National Library of Medicine (MedlinePlus)',
            'title': 'Ear Infections',
            'url': 'https://medlineplus.gov/earinfections.html',
            'version': 'Online health topic; accessed 2026-12-22',
            'publication_date': '',
            'verified_on': SEED_VERIFIED_ON,
            'section': 'Summary; symptoms in young children; treatments',
        }],
    },
    {
        'entry_type': 'condition',
        'name': 'Urinary tract infection (UTI)',
        'category': 'kidney-urinary',
        'symptoms': (
            'Possible symptoms listed include pain or burning with urination, fever, tiredness or shakiness, '
            'frequent urge to urinate, lower-belly pressure, cloudy or reddish urine, and back or side pain below the ribs.'
        ),
        'explanation': (
            'A UTI affects the urinary system. People of any age or sex can have one; diagnosis requires assessment '
            'and may include a urine test.'
        ),
        'treatment_categories': (
            'The source says treatment is with antibiotics. This is not a recommendation to self-start antibiotics; '
            'a clinician must assess and select care.'
        ),
        'when_to_consult': 'If you think you may have a UTI, the source advises seeing a doctor for evaluation and testing.',
        'related_terms': 'urination; burning; urinary; kidney; bladder',
        'sources': [{
            'organization': 'U.S. National Library of Medicine (MedlinePlus)',
            'title': 'Urinary Tract Infections',
            'url': 'https://medlineplus.gov/urinarytractinfections.html',
            'version': 'Online health topic; accessed 2026-12-22',
            'publication_date': '',
            'verified_on': SEED_VERIFIED_ON,
            'section': 'Summary; symptoms; diagnosis and treatment',
        }],
    },
)

SEED_RELATIONS = (
    ('Type 2 diabetes', 'Metformin', 'related_medicine'),
)

MEDICINE_INTENT_TERMS = (
    'medicine', 'medicines', 'medication', 'medications', 'tablet', 'tablets',
    'pill', 'pills', 'drug', 'drugs', 'side effect', 'side effects', 'dosage',
    'dose', 'prescribe', 'prescription', 'brand name', 'interactions',
    'medicine information', 'mandu', 'maathra', 'matra', 'మందు', 'మాత్ర',
    'దుష్ప్రభావాలు', 'మందులు',
)

SEARCH_STOP_WORDS = {
    'what', 'which', 'when', 'where', 'why', 'how', 'is', 'are', 'this', 'that',
    'the', 'a', 'an', 'for', 'of', 'to', 'in', 'on', 'can', 'i', 'me', 'my',
    'use', 'used', 'uses', 'medicine', 'medicines', 'medication', 'medications',
    'tablet', 'tablets', 'pill', 'pills', 'drug', 'drugs', 'side', 'effect',
    'effects', 'dose', 'dosage', 'please', 'tell', 'about', 'and', 'or',
}


def initialize_medicine_database(conn):
    conn.executescript(
        '''
        CREATE TABLE IF NOT EXISTS medical_admins (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            disabled_at TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS medical_categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            slug TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL UNIQUE
        );

        CREATE TABLE IF NOT EXISTS medical_knowledge (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            entry_type TEXT NOT NULL CHECK(entry_type IN ('medicine', 'condition')),
            name TEXT NOT NULL,
            generic_name TEXT NOT NULL DEFAULT '',
            brand_names TEXT NOT NULL DEFAULT '',
            category_id INTEGER NOT NULL,
            drug_class TEXT NOT NULL DEFAULT '',
            common_uses TEXT NOT NULL DEFAULT '',
            mechanism TEXT NOT NULL DEFAULT '',
            common_side_effects TEXT NOT NULL DEFAULT '',
            serious_adverse_effects TEXT NOT NULL DEFAULT '',
            contraindications TEXT NOT NULL DEFAULT '',
            interactions TEXT NOT NULL DEFAULT '',
            pregnancy_breastfeeding TEXT NOT NULL DEFAULT '',
            age_restrictions TEXT NOT NULL DEFAULT '',
            prescription_classification TEXT NOT NULL DEFAULT '',
            symptoms TEXT NOT NULL DEFAULT '',
            explanation TEXT NOT NULL DEFAULT '',
            treatment_categories TEXT NOT NULL DEFAULT '',
            commonly_used_medicines TEXT NOT NULL DEFAULT '',
            non_medication_management TEXT NOT NULL DEFAULT '',
            when_to_consult TEXT NOT NULL DEFAULT '',
            emergency_warning_signs TEXT NOT NULL DEFAULT '',
            related_terms TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'draft'
                CHECK(status IN ('draft', 'approved', 'rejected')),
            verified_on TEXT NOT NULL DEFAULT '',
            review_notes TEXT NOT NULL DEFAULT '',
            created_by INTEGER,
            updated_by INTEGER,
            reviewed_by INTEGER,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            reviewed_at TIMESTAMP,
            UNIQUE(entry_type, name),
            FOREIGN KEY(category_id) REFERENCES medical_categories(id),
            FOREIGN KEY(created_by) REFERENCES medical_admins(id),
            FOREIGN KEY(updated_by) REFERENCES medical_admins(id),
            FOREIGN KEY(reviewed_by) REFERENCES medical_admins(id)
        );

        CREATE TABLE IF NOT EXISTS medical_sources (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            organization TEXT NOT NULL,
            title TEXT NOT NULL,
            url TEXT NOT NULL,
            source_version TEXT NOT NULL DEFAULT '',
            publication_date TEXT NOT NULL DEFAULT '',
            verified_on TEXT NOT NULL DEFAULT '',
            UNIQUE(url, source_version)
        );

        CREATE TABLE IF NOT EXISTS medical_knowledge_sources (
            knowledge_id INTEGER NOT NULL,
            source_id INTEGER NOT NULL,
            source_section TEXT NOT NULL DEFAULT '',
            PRIMARY KEY(knowledge_id, source_id),
            FOREIGN KEY(knowledge_id) REFERENCES medical_knowledge(id) ON DELETE CASCADE,
            FOREIGN KEY(source_id) REFERENCES medical_sources(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS medical_knowledge_relations (
            knowledge_id INTEGER NOT NULL,
            related_knowledge_id INTEGER NOT NULL,
            relation_type TEXT NOT NULL DEFAULT 'related',
            PRIMARY KEY(knowledge_id, related_knowledge_id, relation_type),
            FOREIGN KEY(knowledge_id) REFERENCES medical_knowledge(id) ON DELETE CASCADE,
            FOREIGN KEY(related_knowledge_id) REFERENCES medical_knowledge(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_medical_knowledge_status_type
            ON medical_knowledge(status, entry_type, category_id);
        CREATE INDEX IF NOT EXISTS idx_medical_sources_url
            ON medical_sources(url);
        '''
    )
    conn.executemany(
        'INSERT OR IGNORE INTO medical_categories (slug, name) VALUES (?, ?)',
        MEDICAL_CATEGORIES,
    )

    for seed in SEED_ENTRIES:
        category = conn.execute(
            'SELECT id FROM medical_categories WHERE slug = ?', (seed['category'],)
        ).fetchone()
        if not category:
            continue
        values = {field: seed.get(field, '') for field in ENTRY_FIELDS}
        conn.execute(
            '''INSERT OR IGNORE INTO medical_knowledge
               (entry_type, name, generic_name, brand_names, category_id, drug_class,
                common_uses, mechanism, common_side_effects, serious_adverse_effects,
                contraindications, interactions, pregnancy_breastfeeding, age_restrictions,
                prescription_classification, symptoms, explanation, treatment_categories,
                commonly_used_medicines, non_medication_management, when_to_consult,
                emergency_warning_signs, related_terms, status, verified_on)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                       'approved', ?)''',
            (
                seed['entry_type'], seed['name'], values['generic_name'], values['brand_names'],
                category['id'], values['drug_class'], values['common_uses'], values['mechanism'],
                values['common_side_effects'], values['serious_adverse_effects'],
                values['contraindications'], values['interactions'],
                values['pregnancy_breastfeeding'], values['age_restrictions'],
                values['prescription_classification'], values['symptoms'], values['explanation'],
                values['treatment_categories'], values['commonly_used_medicines'],
                values['non_medication_management'], values['when_to_consult'],
                values['emergency_warning_signs'], values['related_terms'], SEED_VERIFIED_ON,
            ),
        )
        knowledge = conn.execute(
            'SELECT id FROM medical_knowledge WHERE entry_type = ? AND name = ?',
            (seed['entry_type'], seed['name']),
        ).fetchone()
        for source in seed.get('sources', []):
            conn.execute(
                '''INSERT OR IGNORE INTO medical_sources
                   (organization, title, url, source_version, publication_date, verified_on)
                   VALUES (?, ?, ?, ?, ?, ?)''',
                (
                    source['organization'], source['title'], source['url'],
                    source['version'], source.get('publication_date', ''),
                    source['verified_on'],
                ),
            )
            source_row = conn.execute(
                'SELECT id FROM medical_sources WHERE url = ? AND source_version = ?',
                (source['url'], source['version']),
            ).fetchone()
            conn.execute(
                '''INSERT OR IGNORE INTO medical_knowledge_sources
                   (knowledge_id, source_id, source_section) VALUES (?, ?, ?)''',
                (knowledge['id'], source_row['id'], source.get('section', '')),
            )

    for entry_name, related_name, relation_type in SEED_RELATIONS:
        entry = conn.execute(
            'SELECT id FROM medical_knowledge WHERE name = ?', (entry_name,)
        ).fetchone()
        related = conn.execute(
            'SELECT id FROM medical_knowledge WHERE name = ?', (related_name,)
        ).fetchone()
        if entry and related:
            conn.execute(
                '''INSERT OR IGNORE INTO medical_knowledge_relations
                   (knowledge_id, related_knowledge_id, relation_type) VALUES (?, ?, ?)''',
                (entry['id'], related['id'], relation_type),
            )
    conn.commit()


def is_medicine_question(message, conn=None):
    normalized = message.casefold()
    if any(term in normalized for term in MEDICINE_INTENT_TERMS):
        return True
    if conn is None:
        return False
    rows = conn.execute(
        '''SELECT name, generic_name, brand_names FROM medical_knowledge
           WHERE entry_type = 'medicine' AND status = 'approved' '''
    ).fetchall()
    for row in rows:
        for alias in (row['name'], row['generic_name'], row['brand_names']):
            for candidate in re.split(r'[;,|]', alias or ''):
                candidate = candidate.strip().casefold()
                if candidate and re.search(
                    r'(?<!\w)' + re.escape(candidate) + r'(?!\w)', normalized
                ):
                    return True
    return False


def _row_sources(conn, knowledge_id):
    rows = conn.execute(
        '''SELECT s.organization, s.title, s.url, s.source_version AS version,
                  s.publication_date, s.verified_on, ks.source_section AS section
           FROM medical_sources s
           JOIN medical_knowledge_sources ks ON ks.source_id = s.id
           WHERE ks.knowledge_id = ? ORDER BY s.organization, s.title''',
        (knowledge_id,),
    ).fetchall()
    return [dict(row) for row in rows]


def is_review_due(verified_on):
    if not verified_on:
        return True
    try:
        return date.today() - date.fromisoformat(verified_on) > timedelta(days=365)
    except ValueError:
        return True


def _row_relations(conn, knowledge_id):
    rows = conn.execute(
        '''SELECT k.id, k.entry_type, k.name, r.relation_type
           FROM medical_knowledge_relations r
           JOIN medical_knowledge k ON k.id = r.related_knowledge_id
           WHERE r.knowledge_id = ? AND k.status = 'approved'
           ORDER BY k.name''',
        (knowledge_id,),
    ).fetchall()
    return [dict(row) for row in rows]


def serialize_entry(conn, row, include_review=False):
    entry = dict(row)
    entry['sources'] = _row_sources(conn, row['id'])
    entry['related_entries'] = _row_relations(conn, row['id'])
    entry['review_due'] = is_review_due(row['verified_on'])
    if not include_review:
        entry.pop('created_by', None)
        entry.pop('updated_by', None)
        entry.pop('reviewed_by', None)
        entry.pop('review_notes', None)
        entry.pop('created_at', None)
        entry.pop('updated_at', None)
        entry.pop('reviewed_at', None)
    return entry


def list_categories(conn):
    return [
        dict(row) for row in conn.execute(
            'SELECT id, slug, name FROM medical_categories ORDER BY name'
        ).fetchall()
    ]


def search_knowledge(conn, query='', entry_type='', category_slug='', limit=40):
    clauses = ["k.status = 'approved'"]
    values = []
    if entry_type in ('medicine', 'condition'):
        clauses.append('k.entry_type = ?')
        values.append(entry_type)
    if category_slug:
        clauses.append('c.slug = ?')
        values.append(category_slug)
    normalized_query = query.strip().casefold()
    if normalized_query:
        terms = [
            term for term in re.findall(r'[\w\u0c00-\u0c7f]+', normalized_query)
            if len(term) > 1 and term not in SEARCH_STOP_WORDS
        ][:8]
        if terms:
            searchable_fields = (
                'name', 'generic_name', 'brand_names', 'drug_class', 'common_uses',
                'mechanism', 'common_side_effects', 'serious_adverse_effects',
                'contraindications', 'interactions', 'symptoms', 'explanation',
                'treatment_categories', 'commonly_used_medicines',
                'non_medication_management', 'when_to_consult',
                'emergency_warning_signs', 'related_terms',
            )
            term_clauses = []
            for term in terms:
                term_clauses.append('(' + ' OR '.join(
                    'lower(k.{}) LIKE ?'.format(field) for field in searchable_fields
                ) + ')')
                pattern = '%' + term + '%'
                values.extend([pattern] * len(searchable_fields))
            clauses.append('(' + ' OR '.join(term_clauses) + ')')
    sql = '''SELECT k.id, k.entry_type, k.name, k.generic_name, k.brand_names,
                    k.common_uses, k.symptoms, k.explanation, k.verified_on,
                    c.slug AS category_slug, c.name AS category
             FROM medical_knowledge k
             JOIN medical_categories c ON c.id = k.category_id
             WHERE {} ORDER BY k.name LIMIT ?'''.format(' AND '.join(clauses))
    values.append(max(1, min(limit, 100)))
    rows = conn.execute(sql, values).fetchall()
    results = []
    for row in rows:
        item = dict(row)
        item['sources'] = _row_sources(conn, row['id'])
        item['related_entries'] = _row_relations(conn, row['id'])
        results.append(item)
    return results


def retrieve_medicine_context(conn, message, limit=3):
    terms = [
        term for term in re.findall(r'[\w\u0c00-\u0c7f]+', message.casefold())
        if len(term) > 1 and term not in SEARCH_STOP_WORDS
    ]
    if not terms:
        return []
    rows = conn.execute(
        '''SELECT k.*, c.name AS category, c.slug AS category_slug
           FROM medical_knowledge k
           JOIN medical_categories c ON c.id = k.category_id
           WHERE k.status = 'approved'
           ORDER BY CASE WHEN k.entry_type = 'medicine' THEN 0 ELSE 1 END, k.name'''
    ).fetchall()
    scored = []
    for row in rows:
        name_text = ' '.join((row['name'], row['generic_name'], row['brand_names'])).casefold()
        searchable = ' '.join(
            str(row[field] or '') for field in (
                'common_uses', 'symptoms', 'explanation', 'related_terms',
                'treatment_categories', 'commonly_used_medicines',
            )
        ).casefold()
        exact = sum(3 for term in terms if term in name_text)
        matches = sum(1 for term in terms if term in searchable)
        score = exact + matches
        if score:
            scored.append((score, row))
    scored.sort(key=lambda item: (-item[0], item[1]['entry_type'] != 'medicine', item[1]['name']))
    return [
        serialize_entry(conn, row)
        for score, row in scored[:limit]
    ]


def _valid_source(source):
    if not isinstance(source, dict):
        return False
    organization = str(source.get('organization', '')).strip()
    title = str(source.get('title', '')).strip()
    url = str(source.get('url', '')).strip()
    parsed = urlparse(url)
    source_verified_on = str(source.get('verified_on', '')).strip()
    return (
        len(organization) <= 180 and bool(organization)
        and len(title) <= 240 and bool(title)
        and len(url) <= 1000 and parsed.scheme == 'https' and bool(parsed.netloc)
        and len(str(source.get('version', ''))) <= 120
        and len(str(source.get('publication_date', ''))) <= 40
        and len(source_verified_on) <= 10
        and (not source_verified_on or _valid_date(source_verified_on))
        and len(str(source.get('section', ''))) <= 500
    )


def _valid_date(value):
    if not isinstance(value, str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', value):
        return False
    try:
        from datetime import date
        date.fromisoformat(value)
        return True
    except ValueError:
        return False


def _admin_active(conn):
    admin_id = session.get('medical_admin_id')
    if session.get('user_type') != 'medical_admin' or not isinstance(admin_id, int):
        return False
    return conn.execute(
        'SELECT 1 FROM medical_admins WHERE id = ? AND disabled_at IS NULL',
        (admin_id,),
    ).fetchone() is not None


def _csrf_valid():
    supplied = request.headers.get('X-CSRF-Token') or request.form.get('csrf_token', '')
    expected = session.get('medical_admin_csrf', '')
    return bool(supplied and expected and secrets.compare_digest(supplied, expected))


def _validated_entry(payload):
    if not isinstance(payload, dict):
        return None, 'A JSON entry is required.'
    entry_type = payload.get('entry_type')
    name = payload.get('name')
    category_slug = payload.get('category_slug')
    if entry_type not in ('medicine', 'condition'):
        return None, 'Choose a medicine or condition entry.'
    if not isinstance(name, str) or not name.strip() or len(name.strip()) > 180:
        return None, 'Name must contain 1 to 180 characters.'
    if not isinstance(category_slug, str) or not category_slug:
        return None, 'Choose a category.'
    values = {
        'entry_type': entry_type,
        'name': name.strip(),
        'category_slug': category_slug,
    }
    for field in ENTRY_FIELDS:
        value = payload.get(field, '')
        if not isinstance(value, str) or len(value) > 6000:
            return None, 'Each information field must be text of 6,000 characters or fewer.'
        values[field] = value.strip()
    verified_on = payload.get('verified_on', '')
    if not isinstance(verified_on, str) or len(verified_on) > 10:
        return None, 'Verified date must use YYYY-MM-DD.'
    if verified_on and not _valid_date(verified_on):
        return None, 'Verified date must be a valid YYYY-MM-DD date.'
    values['verified_on'] = verified_on
    sources = payload.get('sources', [])
    if not isinstance(sources, list) or len(sources) > 12:
        return None, 'Provide no more than 12 source references.'
    if any(not _valid_source(source) for source in sources):
        return None, 'Each source needs an organization, title, and secure HTTPS URL.'
    values['sources'] = sources
    related = payload.get('related_entry_ids', [])
    if not isinstance(related, list) or len(related) > 20 or any(
        isinstance(item, bool) or not isinstance(item, int) or item < 1 for item in related
    ):
        return None, 'Related entry IDs must be a list of valid IDs.'
    values['related_entry_ids'] = sorted(set(related))
    return values, None


def _save_entry(conn, values, admin_id, entry_id=None):
    category = conn.execute(
        'SELECT id FROM medical_categories WHERE slug = ?', (values['category_slug'],)
    ).fetchone()
    if not category:
        raise ValueError('The selected category does not exist.')

    columns = list(ENTRY_FIELDS)
    fields = ['entry_type', 'name'] + columns
    field_values = [values['entry_type'], values['name']]
    field_values.extend(values[field] for field in columns)
    if entry_id is None:
        insert_columns = fields + [
            'category_id', 'verified_on', 'status', 'created_by', 'updated_by',
        ]
        placeholders = ', '.join('?' for _ in insert_columns)
        conn.execute(
            '''INSERT INTO medical_knowledge
               ({}) VALUES ({})'''.format(', '.join(insert_columns), placeholders),
            field_values + [
                category['id'], values['verified_on'], 'draft', admin_id, admin_id,
            ],
        )
        saved_id = conn.execute('SELECT last_insert_rowid()').fetchone()[0]
    else:
        exists = conn.execute(
            'SELECT id FROM medical_knowledge WHERE id = ?', (entry_id,)
        ).fetchone()
        if not exists:
            raise LookupError('Knowledge entry not found.')
        assignments = ', '.join('{} = ?'.format(field) for field in fields)
        update_values = field_values + [category['id'], values['verified_on'], admin_id, entry_id]
        conn.execute(
            '''UPDATE medical_knowledge SET {}, category_id = ?, verified_on = ?,
               status = 'draft', updated_by = ?, reviewed_by = NULL, reviewed_at = NULL,
               review_notes = '', updated_at = CURRENT_TIMESTAMP WHERE id = ?'''.format(assignments),
            update_values,
        )
        saved_id = entry_id

    conn.execute(
        'DELETE FROM medical_knowledge_sources WHERE knowledge_id = ?', (saved_id,)
    )
    conn.execute(
        'DELETE FROM medical_knowledge_relations WHERE knowledge_id = ?', (saved_id,)
    )
    for source in values['sources']:
        conn.execute(
            '''INSERT OR IGNORE INTO medical_sources
               (organization, title, url, source_version, publication_date, verified_on)
               VALUES (?, ?, ?, ?, ?, ?)''',
            (
                source['organization'].strip(), source['title'].strip(),
                source['url'].strip(), source.get('version', '').strip(),
                source.get('publication_date', '').strip(),
                source.get('verified_on', '').strip(),
            ),
        )
        source_row = conn.execute(
            'SELECT id FROM medical_sources WHERE url = ? AND source_version = ?',
            (source['url'].strip(), source.get('version', '').strip()),
        ).fetchone()
        conn.execute(
            '''INSERT INTO medical_knowledge_sources
               (knowledge_id, source_id, source_section) VALUES (?, ?, ?)''',
            (saved_id, source_row['id'], source.get('section', '').strip()),
        )
    for related_id in values['related_entry_ids']:
        if related_id == saved_id:
            continue
        related = conn.execute(
            'SELECT id FROM medical_knowledge WHERE id = ?', (related_id,)
        ).fetchone()
        if not related:
            continue
        conn.execute(
            '''INSERT OR IGNORE INTO medical_knowledge_relations
               (knowledge_id, related_knowledge_id, relation_type) VALUES (?, ?, 'related')''',
            (saved_id, related_id),
        )
    conn.commit()
    return saved_id


def register_medicine_routes(app, get_db):
    blueprint = Blueprint('medicine', __name__)

    def close_db(conn):
        conn.close()

    def admin_api_guard(conn, require_csrf=False):
        if not _admin_active(conn):
            return jsonify({'error': 'Authorized medical administrator access is required.'}), 403
        if require_csrf and not _csrf_valid():
            return jsonify({'error': 'The admin session token is invalid or expired.'}), 400
        return None

    @blueprint.get('/medicine-library')
    def library_page():
        conn = get_db()
        try:
            categories = list_categories(conn)
        finally:
            close_db(conn)
        return render_template('medicine_library.html', categories=categories)

    @blueprint.get('/api/medicine-library/categories')
    def categories_api():
        conn = get_db()
        try:
            return jsonify(list_categories(conn))
        finally:
            close_db(conn)

    @blueprint.get('/api/medicine-library/search')
    def search_api():
        query = request.args.get('q', '').strip()
        entry_type = request.args.get('type', '').strip()
        category_slug = request.args.get('category', '').strip()
        if len(query) > 120 or entry_type not in ('', 'medicine', 'condition'):
            return jsonify({'error': 'Search text or entry type is invalid.'}), 400
        conn = get_db()
        try:
            return jsonify(search_knowledge(conn, query, entry_type, category_slug))
        finally:
            close_db(conn)

    @blueprint.get('/api/medicine-library/entries/<int:entry_id>')
    def entry_detail_api(entry_id):
        conn = get_db()
        try:
            row = conn.execute(
                '''SELECT k.*, c.slug AS category_slug, c.name AS category
                   FROM medical_knowledge k
                   JOIN medical_categories c ON c.id = k.category_id
                   WHERE k.id = ? AND k.status = 'approved' ''',
                (entry_id,),
            ).fetchone()
            if not row:
                return jsonify({'error': 'Reviewed entry not found.'}), 404
            return jsonify(serialize_entry(conn, row))
        finally:
            close_db(conn)

    @blueprint.get('/api/medicine-library/compare')
    def compare_api():
        raw_ids = request.args.get('ids', '')
        try:
            ids = [int(value) for value in raw_ids.split(',') if value]
        except ValueError:
            return jsonify({'error': 'Medicine IDs must be comma-separated numbers.'}), 400
        if len(ids) < 2 or len(ids) > 4 or len(set(ids)) != len(ids):
            return jsonify({'error': 'Select between 2 and 4 different medicines.'}), 400
        conn = get_db()
        try:
            placeholders = ','.join('?' for _ in ids)
            rows = conn.execute(
                '''SELECT k.*, c.slug AS category_slug, c.name AS category
                   FROM medical_knowledge k JOIN medical_categories c ON c.id = k.category_id
                   WHERE k.id IN ({}) AND k.entry_type = 'medicine' AND k.status = 'approved'
                   ORDER BY k.name'''.format(placeholders),
                ids,
            ).fetchall()
            if len(rows) != len(ids):
                return jsonify({'error': 'One or more reviewed medicines were not found.'}), 404
            return jsonify([serialize_entry(conn, row) for row in rows])
        finally:
            close_db(conn)

    @blueprint.route('/medical-admin/login', methods=['GET', 'POST'])
    def admin_login():
        if not session.get('medical_admin_csrf'):
            session['medical_admin_csrf'] = secrets.token_urlsafe(32)
        error = None
        if request.method == 'POST':
            if not _csrf_valid():
                error = 'Your sign-in form expired. Reload the page and try again.'
            else:
                email = request.form.get('email', '').strip().casefold()
                password = request.form.get('password', '')
                conn = get_db()
                try:
                    admin = conn.execute(
                        '''SELECT id, email, password_hash FROM medical_admins
                           WHERE lower(email) = ? AND disabled_at IS NULL''',
                        (email,),
                    ).fetchone()
                finally:
                    close_db(conn)
                if admin and check_password_hash(admin['password_hash'], password):
                    session.clear()
                    session['user_type'] = 'medical_admin'
                    session['medical_admin_id'] = admin['id']
                    session['user_email'] = admin['email']
                    session['medical_admin_csrf'] = secrets.token_urlsafe(32)
                    return redirect(url_for('medicine.admin_dashboard'))
                error = 'Invalid administrator credentials.'
        return render_template(
            'medical_admin_login.html',
            csrf_token=session['medical_admin_csrf'],
            error=error,
        )

    @blueprint.get('/medical-admin')
    def admin_dashboard():
        conn = get_db()
        try:
            if not _admin_active(conn):
                return redirect(url_for('medicine.admin_login'))
            categories = list_categories(conn)
        finally:
            close_db(conn)
        return render_template(
            'medical_admin.html',
            categories=categories,
            csrf_token=session['medical_admin_csrf'],
        )

    @blueprint.post('/medical-admin/logout')
    def admin_logout():
        if not _csrf_valid():
            return 'The admin session token is invalid or expired.', 400
        session.clear()
        return redirect(url_for('medicine.admin_login'))

    @blueprint.get('/api/medical-admin/entries')
    def admin_list_entries():
        conn = get_db()
        try:
            denied = admin_api_guard(conn)
            if denied:
                return denied
            status = request.args.get('status', '').strip()
            if status not in ('', 'draft', 'approved', 'rejected', 'review_due'):
                return jsonify({'error': 'Unknown review status.'}), 400
            clauses = []
            params = []
            if status and status != 'review_due':
                clauses.append('k.status = ?')
                params.append(status)
            rows = conn.execute(
                '''SELECT k.*, c.slug AS category_slug, c.name AS category,
                          a.email AS reviewer_email
                   FROM medical_knowledge k
                   JOIN medical_categories c ON c.id = k.category_id
                   LEFT JOIN medical_admins a ON a.id = k.reviewed_by
                   {} ORDER BY k.updated_at DESC, k.name'''.format(
                       ('WHERE ' + ' AND '.join(clauses)) if clauses else ''
                   ),
                params,
            ).fetchall()
            entries = [
                dict(
                    row,
                    sources=_row_sources(conn, row['id']),
                    related_entries=_row_relations(conn, row['id']),
                    review_due=is_review_due(row['verified_on']),
                )
                for row in rows
            ]
            if status == 'review_due':
                entries = [entry for entry in entries if entry['review_due']]
            return jsonify(entries)
        finally:
            close_db(conn)

    @blueprint.get('/api/medical-admin/entries/<int:entry_id>')
    def admin_get_entry(entry_id):
        conn = get_db()
        try:
            denied = admin_api_guard(conn)
            if denied:
                return denied
            row = conn.execute(
                '''SELECT k.*, c.slug AS category_slug, c.name AS category
                   FROM medical_knowledge k JOIN medical_categories c ON c.id = k.category_id
                   WHERE k.id = ?''',
                (entry_id,),
            ).fetchone()
            if not row:
                return jsonify({'error': 'Knowledge entry not found.'}), 404
            return jsonify(serialize_entry(conn, row, include_review=True))
        finally:
            close_db(conn)

    @blueprint.post('/api/medical-admin/entries')
    def admin_create_entry():
        conn = get_db()
        try:
            denied = admin_api_guard(conn, require_csrf=True)
            if denied:
                return denied
            values, error = _validated_entry(request.get_json(silent=True))
            if error:
                return jsonify({'error': error}), 400
            try:
                entry_id = _save_entry(conn, values, session['medical_admin_id'])
            except sqlite3.IntegrityError:
                conn.rollback()
                return jsonify({'error': 'An entry with that type and name already exists.'}), 409
            except ValueError as exc:
                conn.rollback()
                return jsonify({'error': str(exc)}), 400
            return jsonify({'id': entry_id, 'status': 'draft'}), 201
        finally:
            close_db(conn)

    @blueprint.put('/api/medical-admin/entries/<int:entry_id>')
    def admin_update_entry(entry_id):
        conn = get_db()
        try:
            denied = admin_api_guard(conn, require_csrf=True)
            if denied:
                return denied
            values, error = _validated_entry(request.get_json(silent=True))
            if error:
                return jsonify({'error': error}), 400
            try:
                _save_entry(conn, values, session['medical_admin_id'], entry_id)
            except LookupError as exc:
                conn.rollback()
                return jsonify({'error': str(exc)}), 404
            except sqlite3.IntegrityError:
                conn.rollback()
                return jsonify({'error': 'An entry with that type and name already exists.'}), 409
            except ValueError as exc:
                conn.rollback()
                return jsonify({'error': str(exc)}), 400
            return jsonify({'id': entry_id, 'status': 'draft'})
        finally:
            close_db(conn)

    @blueprint.post('/api/medical-admin/entries/<int:entry_id>/approve')
    def admin_approve_entry(entry_id):
        conn = get_db()
        try:
            denied = admin_api_guard(conn, require_csrf=True)
            if denied:
                return denied
            data = request.get_json(silent=True)
            if not isinstance(data, dict) or not _valid_date(data.get('verified_on')):
                return jsonify({'error': 'A valid source verification date is required.'}), 400
            row = conn.execute(
                '''SELECT k.status, COUNT(ks.source_id) AS source_count
                   FROM medical_knowledge k
                   LEFT JOIN medical_knowledge_sources ks ON ks.knowledge_id = k.id
                   WHERE k.id = ? GROUP BY k.id''',
                (entry_id,),
            ).fetchone()
            if not row:
                return jsonify({'error': 'Knowledge entry not found.'}), 404
            if row['source_count'] < 1:
                return jsonify({'error': 'Add at least one source before approval.'}), 400
            if row['status'] == 'approved':
                return jsonify({'error': 'This entry is already approved.'}), 409
            conn.execute(
                '''UPDATE medical_knowledge
                   SET status = 'approved', verified_on = ?, reviewed_by = ?,
                       reviewed_at = CURRENT_TIMESTAMP, review_notes = '',
                       updated_at = CURRENT_TIMESTAMP
                   WHERE id = ?''',
                (data['verified_on'], session['medical_admin_id'], entry_id),
            )
            conn.commit()
            return jsonify({'id': entry_id, 'status': 'approved'})
        finally:
            close_db(conn)

    @blueprint.post('/api/medical-admin/entries/<int:entry_id>/reject')
    def admin_reject_entry(entry_id):
        conn = get_db()
        try:
            denied = admin_api_guard(conn, require_csrf=True)
            if denied:
                return denied
            data = request.get_json(silent=True)
            notes = data.get('review_notes', '').strip() if isinstance(data, dict) else ''
            if not notes or len(notes) > 1000:
                return jsonify({'error': 'Provide review notes between 1 and 1,000 characters.'}), 400
            updated = conn.execute(
                '''UPDATE medical_knowledge
                   SET status = 'rejected', reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP,
                       review_notes = ?, updated_at = CURRENT_TIMESTAMP
                   WHERE id = ? AND status != 'approved' ''',
                (session['medical_admin_id'], notes, entry_id),
            )
            if updated.rowcount == 0:
                exists = conn.execute(
                    'SELECT status FROM medical_knowledge WHERE id = ?', (entry_id,)
                ).fetchone()
                if not exists:
                    return jsonify({'error': 'Knowledge entry not found.'}), 404
                return jsonify({'error': 'Edit an approved entry to return it to draft before review.'}), 409
            conn.commit()
            return jsonify({'id': entry_id, 'status': 'rejected'})
        finally:
            close_db(conn)

    @app.cli.command('create-medical-admin')
    @click.option('--email', prompt=True, help='Administrator email address.')
    @click.password_option(
        confirmation_prompt=True,
        help='Use a unique password of at least 12 characters.',
    )
    def create_medical_admin(email, password):
        """Create an administrator for the reviewed medicine knowledge library."""
        normalized_email = email.strip().casefold()
        if not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+', normalized_email):
            raise click.ClickException('Enter a valid email address.')
        if len(password) < 12:
            raise click.ClickException('Administrator passwords must be at least 12 characters.')
        conn = get_db()
        try:
            initialize_medicine_database(conn)
            conn.execute(
                'INSERT INTO medical_admins (email, password_hash) VALUES (?, ?)',
                (normalized_email, generate_password_hash(password)),
            )
            conn.commit()
        except sqlite3.IntegrityError as exc:
            conn.rollback()
            raise click.ClickException('An administrator with that email already exists.') from exc
        finally:
            close_db(conn)
        click.echo('Medical administrator created.')

    app.register_blueprint(blueprint)
