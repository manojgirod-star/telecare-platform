import os
import sys

from app import AIServiceError, generate_ai_response


def main():
    if not os.getenv('GEMINI_API_KEY', '').strip():
        print('Gemini check failed: GEMINI_API_KEY is not configured in .env.')
        return 1

    try:
        response = generate_ai_response(
            [{'role': 'user', 'content': 'Reply briefly that the Gemini connection works.'}],
            'en',
        )
    except AIServiceError as exc:
        print('Gemini check failed:', str(exc))
        return 1

    print('Gemini API connection succeeded.')
    print(response)
    return 0


if __name__ == '__main__':
    sys.exit(main())
