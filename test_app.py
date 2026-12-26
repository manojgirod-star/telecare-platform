import os
import tempfile
import unittest
from datetime import datetime, timedelta
from unittest.mock import Mock, patch

import app as telecare
import httpx2
from google.genai import errors as genai_errors
from werkzeug.security import generate_password_hash


class HealthcareAssistantTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.previous_db_path = telecare.DB_PATH
        telecare.DB_PATH = os.path.join(self.temp_dir.name, 'test.db')
        telecare.init_db()
        self.client = telecare.app.test_client()
        telecare.app.config['TESTING'] = True
        with self.client.session_transaction() as session:
            session['user_id'] = 1
            session['user_type'] = 'patient'
        self.api_key_patch = patch.dict(os.environ, {'GEMINI_API_KEY': ''})
        self.api_key_patch.start()

    def tearDown(self):
        self.api_key_patch.stop()
        telecare.DB_PATH = self.previous_db_path
        self.temp_dir.cleanup()

    def post_chat(self, message):
        return self.client.post('/api/chatbot', json={'message': message})

    def create_saved_conversation(self):
        response = self.client.post('/api/chat/conversations', json={'consent': True})
        self.assertEqual(response.status_code, 201)
        return response.get_json()['id']

    def sign_in_medical_admin(self):
        conn = telecare.get_db()
        cursor = conn.execute(
            'INSERT INTO medical_admins (email, password_hash) VALUES (?, ?)',
            ('reviewer@telecare.test', generate_password_hash('test-admin-password')),
        )
        conn.commit()
        admin_id = cursor.lastrowid
        conn.close()
        with self.client.session_transaction() as session:
            session.clear()
            session['user_type'] = 'medical_admin'
            session['medical_admin_id'] = admin_id
            session['medical_admin_csrf'] = 'test-csrf-token'
        return admin_id

    def publish_slot(self, doctor_id=1):
        slot = (datetime.now() + timedelta(days=3)).replace(
            hour=10, minute=0, second=0, microsecond=0
        ).strftime('%Y-%m-%dT%H:%M')
        with self.client.session_transaction() as session:
            session['user_type'] = 'doctor'
            session['user_id'] = doctor_id
        response = self.client.post(
            '/api/doctor/availability', json={'appointment_date': slot}
        )
        self.assertEqual(response.status_code, 201)
        with self.client.session_transaction() as session:
            session['user_type'] = 'patient'
            session['user_id'] = 1
        return slot

    def test_romanized_telugu_cold_returns_general_physician(self):
        with patch.object(telecare, 'generate_ai_response', return_value='Gemini response in Telugu.'):
            response = self.post_chat('Naku cold undhi')
        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertTrue(payload['ai_available'])
        self.assertEqual(payload['response'], 'Gemini response in Telugu.')
        self.assertEqual(payload['doctors'][0]['specialty'], 'General Physician')

    def test_fever_and_combined_symptoms_are_understood(self):
        with patch.object(
            telecare,
            'generate_ai_response',
            side_effect=['Gemini fever response.', 'Gemini combined-symptom response.'],
        ):
            fever_response = self.post_chat('I have fever for three days')
            combined_response = self.post_chat('Naku headache and cough undhi')
        self.assertEqual(fever_response.status_code, 200)
        self.assertEqual(combined_response.status_code, 200)
        fever = fever_response.get_json()
        combined = combined_response.get_json()
        self.assertTrue(fever['doctors'])
        self.assertEqual(fever['response'], 'Gemini fever response.')
        self.assertEqual(combined['doctors'][0]['specialty'], 'General Physician')

    def test_follow_up_uses_latest_symptom_and_prior_chat_context(self):
        with patch.object(
            telecare, 'generate_ai_response', return_value='Gemini used the conversation context.'
        ) as generate:
            response = self.client.post('/api/chatbot', json={
                'message': 'I have fever for three days',
                'history': [{'role': 'user', 'content': 'Naku cold undhi'}],
            })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()['response'], 'Gemini used the conversation context.')
        self.assertEqual(
            generate.call_args.args[0],
            [
                {'role': 'user', 'content': 'Naku cold undhi'},
                {'role': 'user', 'content': 'I have fever for three days'},
            ],
        )

    def test_doctor_request_returns_only_database_doctors(self):
        with patch.object(telecare, 'generate_ai_response', return_value='Gemini doctor response.'):
            response = self.post_chat('Can you show me a doctor?')
        self.assertEqual(response.status_code, 200)
        names = {doctor['name'] for doctor in response.get_json()['doctors']}
        self.assertIn('Dr. Rajesh Kumar', names)

    def test_emergency_skips_ai_and_routine_doctor_recommendations(self):
        with patch.object(telecare, 'generate_ai_response') as generate:
            payload = self.post_chat("I can't breathe").get_json()
        generate.assert_not_called()
        self.assertTrue(payload['emergency'])
        self.assertIn('112', payload['response'])
        self.assertEqual(payload['doctors'], [])

    def test_doctor_published_slot_can_be_booked_only_once(self):
        slot = self.publish_slot()
        with patch.object(
            telecare, 'generate_ai_response', return_value='Gemini appointment guidance.'
        ):
            recommendation_response = self.post_chat('I have a fever and need a doctor')
        self.assertEqual(recommendation_response.status_code, 200)
        recommendation = recommendation_response.get_json()
        doctor = next(
            doctor for doctor in recommendation['doctors']
            if doctor['id'] == 1
        )
        self.assertIn(slot, doctor['available_slots'])
        booking = {
            'doctor_id': doctor['id'],
            'appointment_date': slot,
            'reason': 'Booked via TeleCare chatbot',
        }
        first = self.client.post('/api/appointments', json=booking)
        self.assertEqual(first.status_code, 201)
        appointment_id = first.get_json()['appointment_id']
        self.assertTrue(appointment_id)
        duplicate = self.client.post('/api/appointments', json=booking)
        self.assertEqual(duplicate.status_code, 409)
        appointments = self.client.get('/api/appointments').get_json()
        self.assertTrue(any(item['id'] == appointment_id for item in appointments))

    def test_missing_and_unavailable_ai_return_clear_json_errors(self):
        missing_key = self.post_chat('I have a headache')
        self.assertEqual(missing_key.status_code, 503)
        missing_payload = missing_key.get_json()
        self.assertFalse(missing_payload['ai_available'])
        self.assertEqual(missing_payload['ai_status'], 'missing_api_key')
        self.assertIn('contact support', missing_payload['error'])
        self.assertNotIn('GEMINI_API_KEY', missing_payload['error'])
        self.assertNotIn('response', missing_payload)
        with patch.object(
            telecare, 'generate_ai_response',
            side_effect=telecare.AIServiceError('service_unavailable'),
        ):
            unavailable = self.post_chat('I have a cough')
        self.assertEqual(unavailable.status_code, 503)
        unavailable_payload = unavailable.get_json()
        self.assertFalse(unavailable_payload['ai_available'])
        self.assertEqual(unavailable_payload['ai_status'], 'service_unavailable')
        self.assertIn('AI service is temporarily unavailable', unavailable_payload['error'])
        self.assertNotIn('response', unavailable_payload)

        with patch.dict(os.environ, {'GEMINI_API_KEY': 'test-key'}):
            with patch.object(telecare.genai, 'Client') as sdk:
                sdk.return_value.models.generate_content.side_effect = httpx2.ReadTimeout(
                    'Gemini request timed out.'
                )
                timed_out = self.post_chat('I have a sore throat')
        self.assertEqual(timed_out.status_code, 503)
        timed_out_payload = timed_out.get_json()
        self.assertFalse(timed_out_payload['ai_available'])
        self.assertEqual(timed_out_payload['ai_status'], 'timeout')
        self.assertIn('timed out', timed_out_payload['error'])
        self.assertNotIn('response', timed_out_payload)

    def test_gemini_network_failure_returns_json_error(self):
        with patch.dict(os.environ, {'GEMINI_API_KEY': 'test-key'}):
            with patch.object(telecare.genai, 'Client') as sdk:
                sdk.return_value.models.generate_content.side_effect = httpx2.ConnectError(
                    'Gemini network is unavailable.'
                )
                response = self.post_chat('I have a cough')

        self.assertEqual(response.status_code, 503)
        payload = response.get_json()
        self.assertFalse(payload['ai_available'])
        self.assertEqual(payload['ai_status'], 'network_error')
        self.assertIn('AI connection is temporarily unavailable', payload['error'])
        self.assertNotIn('response', payload)

    def test_disclaimer_only_gemini_reply_returns_clear_error(self):
        client = Mock()
        client.models.generate_content.return_value.text = (
            'For general information only. Avoid sharing your name or contact details. '
            'This assistant cannot diagnose or prescribe.'
        )
        with patch.dict(os.environ, {'GEMINI_API_KEY': 'test-key'}):
            with patch.object(telecare.genai, 'Client', return_value=client):
                response = self.post_chat('I have a headache')

        self.assertEqual(response.status_code, 502)
        payload = response.get_json()
        self.assertFalse(payload['ai_available'])
        self.assertEqual(payload['ai_status'], 'unhelpful_response')
        self.assertIn('Gemini did not return a usable response', payload['error'])
        self.assertNotIn('response', payload)

    def test_rejected_gemini_key_is_reported_without_exposing_key(self):
        auth_error = genai_errors.ClientError(
            403,
            {'error': {'status': 'PERMISSION_DENIED', 'message': 'API key not valid.'}},
        )
        with patch.dict(os.environ, {'GEMINI_API_KEY': 'invalid-test-key'}):
            with patch.object(telecare.genai, 'Client', side_effect=auth_error):
                response = self.post_chat('I have a sore throat')
        self.assertEqual(response.status_code, 503)
        payload = response.get_json()
        self.assertFalse(payload['ai_available'])
        self.assertEqual(payload['ai_status'], 'invalid_api_key')
        self.assertIn('contact support', payload['error'])
        self.assertNotIn('response', payload)
        self.assertNotIn('invalid-test-key', str(payload))

    def test_unavailable_gemini_model_returns_clear_error(self):
        model_error = genai_errors.ClientError(
            404,
            {'error': {'status': 'NOT_FOUND', 'message': 'Model not found.'}},
        )
        with patch.dict(os.environ, {'GEMINI_API_KEY': 'test-key'}):
            with patch.object(telecare.genai, 'Client', side_effect=model_error):
                response = self.post_chat('I have a headache')
        self.assertEqual(response.status_code, 503)
        payload = response.get_json()
        self.assertFalse(payload['ai_available'])
        self.assertEqual(payload['ai_status'], 'model_unavailable')
        self.assertIn('contact support', payload['error'])
        self.assertNotIn('response', payload)

    def test_quota_and_invalid_request_errors_are_classified_safely(self):
        quota_error = genai_errors.ClientError(
            429,
            {'error': {'status': 'RESOURCE_EXHAUSTED', 'message': 'Quota exceeded.'}},
        )
        with patch.dict(os.environ, {'GEMINI_API_KEY': 'test-key'}):
            with patch.object(telecare.genai, 'Client', side_effect=quota_error):
                quota_response = self.post_chat('I have a headache')
        quota_payload = quota_response.get_json()
        self.assertEqual(quota_payload['ai_status'], 'quota_exceeded')
        self.assertEqual(quota_payload['error'], 'AI service is busy. Please try again later.')
        self.assertNotIn('Quota exceeded', str(quota_payload))

        rate_limit_error = genai_errors.ClientError(
            429,
            {'error': {'status': 'TOO_MANY_REQUESTS', 'message': 'Too many requests.'}},
        )
        with patch.dict(os.environ, {'GEMINI_API_KEY': 'test-key'}):
            with patch.object(telecare.genai, 'Client', side_effect=rate_limit_error):
                rate_limit_response = self.post_chat('I have a headache')
        self.assertEqual(rate_limit_response.get_json()['ai_status'], 'rate_limited')

        invalid_request = genai_errors.ClientError(
            400,
            {'error': {'status': 'INVALID_ARGUMENT', 'message': 'Invalid request details.'}},
        )
        with patch.dict(os.environ, {'GEMINI_API_KEY': 'test-key'}):
            with patch.object(telecare.genai, 'Client', side_effect=invalid_request):
                invalid_response = self.post_chat('I have a headache')
        invalid_payload = invalid_response.get_json()
        self.assertEqual(invalid_payload['ai_status'], 'invalid_request')
        self.assertNotIn('Invalid request details', str(invalid_payload))

    def test_permission_denial_is_separate_from_authentication_failure(self):
        permission_error = genai_errors.ClientError(
            403,
            {'error': {'status': 'PERMISSION_DENIED', 'message': 'Model access is denied.'}},
        )
        with patch.dict(os.environ, {'GEMINI_API_KEY': 'test-key'}):
            with patch.object(telecare.genai, 'Client', side_effect=permission_error):
                response = self.post_chat('I have a headache')
        payload = response.get_json()
        self.assertEqual(payload['ai_status'], 'permission_denied')
        self.assertNotIn('Model access is denied', str(payload))

    def test_gemini_sdk_response_is_used_for_ai_reply(self):
        client = Mock()
        client.models.generate_content.return_value.text = 'A generated, cautious response.'
        with patch.dict(os.environ, {'GEMINI_API_KEY': 'test-key'}):
            with patch.object(telecare.genai, 'Client', return_value=client) as sdk:
                answer = telecare.generate_ai_response(
                    [{'role': 'user', 'content': 'I have a headache'}], 'en'
                )
        self.assertEqual(answer, 'A generated, cautious response.')
        sdk.assert_called_once()
        client_args = sdk.call_args.kwargs
        self.assertEqual(client_args['api_key'], 'test-key')
        self.assertEqual(client_args['http_options'].timeout, 12000)
        self.assertEqual(client_args['http_options'].retry_options.attempts, 2)
        call = client.models.generate_content.call_args.kwargs
        self.assertEqual(call['model'], telecare.GEMINI_MODEL)
        self.assertEqual(call['contents'][0].role, 'user')
        self.assertEqual(call['contents'][0].parts[0].text, 'I have a headache')
        self.assertIn('Never diagnose', call['config'].system_instruction)
        self.assertIn('never reply with only a disclaimer', call['config'].system_instruction)
        client.close.assert_called_once()

    def test_chat_requires_patient_session_and_valid_message(self):
        self.client.get('/logout')
        self.assertNotEqual(self.post_chat('I have a fever').status_code, 200)
        with self.client.session_transaction() as session:
            session['user_id'] = 1
            session['user_type'] = 'patient'
        self.assertEqual(self.post_chat('   ').status_code, 400)
        self.assertEqual(self.client.post('/api/chatbot', json={'message': 'x' * 1201}).status_code, 400)

    def test_chat_history_requires_opt_in_and_supports_rename_search_and_delete(self):
        denied = self.client.post('/api/chat/conversations', json={'consent': False})
        self.assertEqual(denied.status_code, 400)

        conversation_id = self.create_saved_conversation()
        saved = self.client.post(
            f'/api/chat/conversations/{conversation_id}/messages',
            json={'messages': [{'role': 'user', 'content': 'I have a headache'}]},
        )
        self.assertEqual(saved.status_code, 201)

        renamed = self.client.patch(
            f'/api/chat/conversations/{conversation_id}',
            json={'title': 'Headache follow-up'},
        )
        self.assertEqual(renamed.status_code, 200)
        self.assertEqual(renamed.get_json()['title'], 'Headache follow-up')

        search = self.client.get('/api/chat/conversations?q=headache')
        self.assertEqual(search.status_code, 200)
        self.assertEqual([item['id'] for item in search.get_json()], [conversation_id])
        messages = self.client.get(f'/api/chat/conversations/{conversation_id}')
        self.assertEqual(messages.get_json()['messages'][0]['content'], 'I have a headache')

        deleted = self.client.delete(f'/api/chat/conversations/{conversation_id}')
        self.assertEqual(deleted.status_code, 200)
        self.assertEqual(
            self.client.get(f'/api/chat/conversations/{conversation_id}').status_code,
            404,
        )
        conn = telecare.get_db()
        message_count = conn.execute(
            'SELECT COUNT(*) FROM chat_messages WHERE conversation_id = ?',
            (conversation_id,),
        ).fetchone()[0]
        conn.close()
        self.assertEqual(message_count, 0)

    def test_chat_history_is_private_to_the_owning_patient(self):
        conversation_id = self.create_saved_conversation()
        conn = telecare.get_db()
        conn.execute(
            '''INSERT INTO patients (name, email, phone, password)
               VALUES (?, ?, ?, ?)''',
            ('Other Patient', 'other@telecare.test', '9000000000', 'test-hash'),
        )
        conn.commit()
        other_patient_id = conn.execute(
            'SELECT id FROM patients WHERE email = ?',
            ('other@telecare.test',),
        ).fetchone()['id']
        conn.close()

        with self.client.session_transaction() as session:
            session['user_id'] = other_patient_id
            session['user_type'] = 'patient'
        self.assertEqual(self.client.get('/api/chat/conversations').get_json(), [])
        self.assertEqual(
            self.client.get(f'/api/chat/conversations/{conversation_id}').status_code,
            404,
        )
        self.assertEqual(
            self.client.delete(f'/api/chat/conversations/{conversation_id}').status_code,
            404,
        )

        with self.client.session_transaction() as session:
            session['user_id'] = 1
            session['user_type'] = 'doctor'
        self.assertEqual(self.client.get('/api/chat/conversations').status_code, 403)

    def test_saved_chat_uses_only_owned_history_and_paginates_messages(self):
        conversation_id = self.create_saved_conversation()
        for role, content in (
            ('user', 'I have a headache'),
            ('assistant', 'I cannot diagnose, but can share general information.'),
        ):
            saved = self.client.post(
                f'/api/chat/conversations/{conversation_id}/messages',
                json={'messages': [{'role': role, 'content': content}]},
            )
            self.assertEqual(saved.status_code, 201)

        with patch.object(
            telecare, 'generate_ai_response', return_value='Please monitor your symptoms.'
        ) as generate:
            response = self.client.post('/api/chatbot', json={
                'message': 'Since yesterday',
                'conversation_id': conversation_id,
                'history': [{'role': 'user', 'content': 'untrusted client history'}],
            })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()['conversation_id'], conversation_id)
        generated_history = generate.call_args.args[0]
        self.assertEqual(
            generated_history,
            [
                {'role': 'user', 'content': 'I have a headache'},
                {'role': 'assistant', 'content': 'I cannot diagnose, but can share general information.'},
                {'role': 'user', 'content': 'Since yesterday'},
            ],
        )

        paged_id = self.create_saved_conversation()
        conn = telecare.get_db()
        conn.executemany(
            '''INSERT INTO chat_messages (conversation_id, role, content)
               VALUES (?, 'user', ?)''',
            [(paged_id, f'Message {index}') for index in range(101)],
        )
        conn.commit()
        conn.close()
        first_page = self.client.get(f'/api/chat/conversations/{paged_id}').get_json()
        self.assertEqual(len(first_page['messages']), 50)
        self.assertTrue(first_page['has_more'])
        second_page = self.client.get(
            f"/api/chat/conversations/{paged_id}?before={first_page['next_before_id']}"
        ).get_json()
        self.assertEqual(len(second_page['messages']), 50)
        self.assertTrue(second_page['has_more'])
        oldest_page = self.client.get(
            f"/api/chat/conversations/{paged_id}?before={second_page['next_before_id']}"
        ).get_json()
        self.assertEqual([item['content'] for item in oldest_page['messages']], ['Message 0'])
        self.assertFalse(oldest_page['has_more'])

    def test_existing_patient_and_doctor_dashboards_still_render(self):
        self.assertEqual(self.client.get('/patient_dashboard').status_code, 200)
        with self.client.session_transaction() as session:
            session['user_id'] = 1
            session['user_type'] = 'doctor'
        self.assertEqual(self.client.get('/doctor_dashboard').status_code, 200)

    def test_medicine_library_searches_names_and_side_effects_with_sources(self):
        page = self.client.get('/medicine-library')
        self.assertEqual(page.status_code, 200)
        categories = self.client.get('/api/medicine-library/categories').get_json()
        self.assertEqual(len(categories), 13)
        for category in categories:
            response = self.client.get(
                f"/api/medicine-library/search?category={category['slug']}"
            )
            self.assertTrue(response.get_json(), f"Missing reviewed coverage: {category['name']}")

        brand_search = self.client.get('/api/medicine-library/search?q=Tylenol')
        self.assertEqual(brand_search.status_code, 200)
        brand_entries = brand_search.get_json()
        self.assertEqual(len(brand_entries), 1)
        self.assertEqual(brand_entries[0]['entry_type'], 'medicine')
        self.assertIn('MedlinePlus', brand_entries[0]['sources'][0]['organization'])

        side_effect_search = self.client.get('/api/medicine-library/search?q=diarrhea')
        self.assertEqual(side_effect_search.status_code, 200)
        self.assertTrue(any(item['name'] == 'Metformin' for item in side_effect_search.get_json()))

    def test_medicine_comparison_returns_only_approved_medicine_entries(self):
        entries = self.client.get(
            '/api/medicine-library/search?type=medicine'
        ).get_json()
        self.assertGreaterEqual(len(entries), 2)
        ids = ','.join(str(item['id']) for item in entries[:2])
        comparison = self.client.get(f'/api/medicine-library/compare?ids={ids}')
        self.assertEqual(comparison.status_code, 200)
        self.assertEqual(len(comparison.get_json()), 2)
        self.assertTrue(all(item['entry_type'] == 'medicine' for item in comparison.get_json()))
        self.assertEqual(
            self.client.get('/api/medicine-library/compare?ids=1').status_code,
            400,
        )

    def test_medicine_chat_uses_reviewed_sources_and_returns_citations(self):
        with patch.object(
            telecare,
            'generate_ai_response',
            return_value='The reviewed reference describes an ingredient used to reduce fever.',
        ) as generate:
            response = self.post_chat('What medicine is used for fever?')
        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertTrue(payload['medical_info_available'])
        self.assertTrue(any(
            'Acetaminophen' in source['title'] for source in payload['medical_sources']
        ))
        self.assertIn('Acetaminophen', generate.call_args.args[2])

    def test_unsupported_medicine_question_does_not_ask_gemini_to_guess(self):
        with patch.object(telecare, 'generate_ai_response') as generate:
            response = self.post_chat('What are the side effects of an unknown medicine?')
        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        generate.assert_not_called()
        self.assertFalse(payload['medical_info_available'])
        self.assertIn('reviewed source information', payload['response'])
        self.assertEqual(payload['medical_sources'], [])

    def test_admin_entries_are_private_until_source_review_and_approval(self):
        self.sign_in_medical_admin()
        entry = {
            'entry_type': 'medicine',
            'name': 'Isolated test medicine',
            'category_slug': 'fever-infections',
            'generic_name': 'Isolated test medicine',
            'common_uses': 'Test-only entry in a temporary database.',
            'verified_on': '2020-01-01',
            'sources': [{
                'organization': 'Test source',
                'title': 'Temporary test reference',
                'url': 'https://example.test/temporary-reference',
                'version': 'test-only',
                'verified_on': '2020-01-01',
                'section': 'Test fixture only',
            }],
        }
        created = self.client.post(
            '/api/medical-admin/entries',
            json=entry,
            headers={'X-CSRF-Token': 'test-csrf-token'},
        )
        self.assertEqual(created.status_code, 201)
        entry_id = created.get_json()['id']
        review_due = self.client.get(
            '/api/medical-admin/entries?status=review_due'
        ).get_json()
        self.assertTrue(any(item['id'] == entry_id for item in review_due))
        hidden = self.client.get(
            '/api/medicine-library/search?q=Isolated+test+medicine'
        ).get_json()
        self.assertFalse(any(item['id'] == entry_id for item in hidden))

        approved = self.client.post(
            f'/api/medical-admin/entries/{entry_id}/approve',
            json={'verified_on': '2026-12-22'},
            headers={'X-CSRF-Token': 'test-csrf-token'},
        )
        self.assertEqual(approved.status_code, 200)
        visible = self.client.get(
            '/api/medicine-library/search?q=Isolated+test+medicine'
        ).get_json()
        self.assertTrue(any(item['id'] == entry_id for item in visible))

    def test_admin_requires_authorization_csrf_and_source_before_approval(self):
        self.assertEqual(self.client.get('/api/medical-admin/entries').status_code, 403)
        self.sign_in_medical_admin()
        missing_csrf = self.client.post(
            '/api/medical-admin/entries',
            json={'entry_type': 'medicine'},
        )
        self.assertEqual(missing_csrf.status_code, 400)

        entry = self.client.post(
            '/api/medical-admin/entries',
            json={
                'entry_type': 'condition',
                'name': 'Draft without a source',
                'category_slug': 'respiratory',
            },
            headers={'X-CSRF-Token': 'test-csrf-token'},
        )
        self.assertEqual(entry.status_code, 201)
        entry_id = entry.get_json()['id']
        approval = self.client.post(
            f'/api/medical-admin/entries/{entry_id}/approve',
            json={'verified_on': '2026-12-22'},
            headers={'X-CSRF-Token': 'test-csrf-token'},
        )
        self.assertEqual(approval.status_code, 400)


if __name__ == '__main__':
    unittest.main()
