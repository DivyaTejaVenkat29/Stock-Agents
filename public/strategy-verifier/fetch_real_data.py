import urllib.request
import json
import time

tickers = {
    'NIFTY50': ('^NSEI', 'NSE: NIFTY 50'),
    'BANKNIFTY': ('^NSEBANK', 'NSE: BANK NIFTY'),
    'RELIANCE': ('RELIANCE.NS', 'NSE: RELIANCE'),
    'HDFCBANK': ('HDFCBANK.NS', 'NSE: HDFC BANK'),
    'TCS': ('TCS.NS', 'NSE: TCS'),
    'INFY': ('INFY.NS', 'NSE: INFOSYS')
}

output = {}

for key, (ticker, name) in tickers.items():
    try:
        url = f'https://query1.finance.yahoo.com/v8/finance/chart/{ticker}?range=1mo&interval=15m'
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'})
        res = urllib.request.urlopen(req, timeout=15)
        d = json.loads(res.read().decode('utf-8'))['chart']['result'][0]
        timestamps = d.get('timestamp', [])
        q = d['indicators']['quote'][0]
        
        candles = []
        for i in range(len(timestamps)):
            if (q['open'][i] is not None and 
                q['close'][i] is not None and 
                q['high'][i] is not None and 
                q['low'][i] is not None):
                
                # Check that it's Monday-Friday (exclude weekends)
                gm = time.gmtime(timestamps[i])
                if gm.tm_wday < 5:  # Monday to Friday
                    candles.append({
                        'time': timestamps[i],
                        'open': round(float(q['open'][i]), 2),
                        'high': round(float(q['high'][i]), 2),
                        'low': round(float(q['low'][i]), 2),
                        'close': round(float(q['close'][i]), 2),
                        'volume': int(q['volume'][i] or 0)
                    })
        
        output[key] = {
            'name': name,
            'basePrice': candles[-1]['close'] if candles else 0,
            'candles': candles
        }
        print(f"Fetched {len(candles)} real candles for {key} ({name}). Last Close: {candles[-1]['close']}")
    except Exception as e:
        print(f"Error fetching {key}: {e}")

# Also fetch BTCUSDT from Binance 15m klines
try:
    btc_url = 'https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=15m&limit=500'
    req = urllib.request.Request(btc_url, headers={'User-Agent': 'Mozilla/5.0'})
    res = urllib.request.urlopen(req, timeout=15)
    btc_data = json.loads(res.read().decode('utf-8'))
    btc_candles = []
    for k in btc_data:
        btc_candles.append({
            'time': int(k[0] // 1000),
            'open': round(float(k[1]), 2),
            'high': round(float(k[2]), 2),
            'low': round(float(k[3]), 2),
            'close': round(float(k[4]), 2),
            'volume': int(float(k[5]))
        })
    output['BTCUSDT'] = {
        'name': 'CRYPTO: BTC/USDT',
        'basePrice': btc_candles[-1]['close'] if btc_candles else 0,
        'candles': btc_candles
    }
    print(f"Fetched {len(btc_candles)} real candles for BTCUSDT. Last Close: {btc_candles[-1]['close']}")
except Exception as e:
    print(f"Error fetching BTCUSDT: {e}")

# Save to real_market_data.json
with open('real_market_data.json', 'w') as f:
    json.dump(output, f)

# Write to real_data.js as a JS global
with open('real_data.js', 'w') as f:
    f.write('const REAL_ASSET_DATA = ' + json.dumps(output) + ';\n')

print("Generated real_data.js successfully!")
