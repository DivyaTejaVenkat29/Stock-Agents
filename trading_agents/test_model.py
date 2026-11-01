import os
import sys
from pathlib import Path
import requests

if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

# Load token from .env if available
env_file = Path(__file__).resolve().parent / ".env"
HF_TOKEN = os.getenv("HF_API_TOKEN", "")
if env_file.exists() and not HF_TOKEN:
    with open(env_file, "r", encoding="utf-8") as f:
        for line in f:
            if line.strip().startswith("HF_API_TOKEN="):
                HF_TOKEN = line.strip().split("=", 1)[1].strip("\"' ")

MODEL_ID = "DivyaTejaVenkat/trading-llama-3.1-8b-nse"
# Modern Hugging Face Inference Router URL
API_URL = f"https://router.huggingface.co/hf-inference/models/{MODEL_ID}"

headers = {"Authorization": f"Bearer {HF_TOKEN}"} if HF_TOKEN else {}

prompt = """<|im_start|>system
Analyze financial news catalyst for Indian equities (NSE).
<|im_end|>
<|im_start|>user
Company: Suzlon Energy (SUZLON.NS) | Headline: Suzlon secures 200MW wind turbine order from Ayana in India
<|im_end|>
<|im_start|>assistant
"""

print(f"[+] Querying fine-tuned model ({MODEL_ID})...")

try:
    from huggingface_hub import InferenceClient
    client = InferenceClient(model=MODEL_ID, token=HF_TOKEN or None)
    out = client.text_generation(prompt, max_new_tokens=150, temperature=0.1)
    print("\n" + "=" * 60)
    print("Fine-Tuned Model Output:")
    print("=" * 60)
    print(out)
except Exception as e:
    print(f"[-] InferenceClient note: {e}")
    print("[*] Trying direct Hugging Face Router endpoint...")
    try:
        res = requests.post(API_URL, headers=headers, json={"inputs": prompt, "parameters": {"max_new_tokens": 150, "temperature": 0.1}})
        print("\n" + "=" * 60)
        print(f"Response Status: {res.status_code}")
        print("=" * 60)
        print(res.text)
    except Exception as re_err:
        print("[-] HTTP Request error:", re_err)



