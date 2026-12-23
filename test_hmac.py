#!/usr/bin/env python3
"""
Тест HMAC-SHA256 верификации Telegram WebApp initData.
Согласно спецификации: https://core.telegram.org/bots/webapps#initializing-mini-apps
"""

import hashlib
import hmac
import json
import urllib.parse
import os
import sys

def compute_hmac(init_data: str, bot_token: str) -> str:
    """Вычисляет HMAC-SHA256 согласно спецификации Telegram."""
    
    # Извлекаем hash из конца строки
    hash_idx = init_data.rfind('&hash=')
    if hash_idx == -1:
        print("ERROR: No hash found")
        return '', '', ''
    
    client_hash = init_data[hash_idx + 6:]  # После '&hash='
    params_str = init_data[:hash_idx]  # Всё до '&hash='
    
    # Парсим параметры (значения URL-encoded!)
    params = []
    for pair in params_str.split('&'):
        eq_idx = pair.find('=')
        if eq_idx > 0:
            key = pair[:eq_idx]
            value = pair[eq_idx + 1:]
            params.append((key, value))
    
    # Сортируем по ключам
    params.sort(key=lambda x: x[0])
    
    # Формируем dataCheckStr: key=value\nkey=value
    # ВАЖНО: значения остаются URL-encoded!
    data_check_str = '\n'.join(f"{k}={v}" for k, v in params)
    
    print(f"dataCheckStr:\n{data_check_str}")
    print(f"\ndataCheckStr raw bytes (first 100):")
    for i, b in enumerate(data_check_str.encode('utf-8')[:100]):
        print(f"{b:02x}", end=' ')
        if (i + 1) % 20 == 0:
            print()
    print()
    
    # Ключ = SHA256("WebAppData") + SHA256(bot_token)
    web_app_data = b'WebAppData'
    bot_token_hash = hashlib.sha256(bot_token.encode('utf-8')).digest()
    
    key = web_app_data + bot_token_hash
    
    print(f"\nKey (hex, first 32 bytes):")
    for i, b in enumerate(key[:32]):
        print(f"{b:02x}", end=' ')
        if (i + 1) % 16 == 0:
            print()
    print(f"\nKey length: {len(key)}")
    
    # HMAC-SHA256
    computed_hash = hmac.new(key, data_check_str.encode('utf-8'), hashlib.sha256).hexdigest()
    
    return computed_hash, client_hash, data_check_str


def test_with_sample():
    """Тестируем на примере из документации Telegram."""
    # Пример из документации (сгенерируем свой)
    bot_token = os.environ.get('TELEGRAM_BOT_TOKEN', '')
    
    if not bot_token:
        print("ERROR: TELEGRAM_BOT_TOKEN not set")
        sys.exit(1)
    
    print(f"Bot token (first 10 chars): {bot_token[:10]}...")
    print("=" * 80)
    
    # Сгенерируем тестовый initData
    import time
    auth_date = str(int(time.time()))
    user = json.dumps({
        'id': 123456789,
        'first_name': 'Test',
        'username': 'testuser',
    })
    chat_instance = '6741801199963493752'
    chat_type = 'sender'
    
    # Формируем параметры
    params = [
        ('auth_date', auth_date),
        ('query_id', 'AAH84k6iAAAAAYCQqFmLQfB'),
        ('user', urllib.parse.quote(user)),
        ('chat_instance', chat_instance),
        ('chat_type', chat_type),
    ]
    
    # Сортируем
    params.sort(key=lambda x: x[0])
    
    # Вычисляем hash
    data_check_str = '\n'.join(f"{k}={v}" for k, v in params)
    web_app_data = b'WebAppData'
    bot_token_hash = hashlib.sha256(bot_token.encode('utf-8')).digest()
    key = web_app_data + bot_token_hash
    computed_hash = hmac.new(key, data_check_str.encode('utf-8'), hashlib.sha256).hexdigest()
    
    # Формируем full initData
    init_data = '&'.join(f"{k}={v}" for k, v in params) + f'&hash={computed_hash}'
    
    print(f"\n=== Generated test initData ===")
    print(f"Full initData: {init_data[:200]}...")
    print(f"Computed hash: {computed_hash}")
    print()
    
    # Теперь тестируем верификацию
    print("=== Testing verification ===")
    computed, client, data_check = compute_hmac(init_data, bot_token)
    print(f"\nComputed: {computed}")
    print(f"Client:   {client}")
    print(f"Match: {computed == client}")


if __name__ == '__main__':
    test_with_sample()
