"""Google Colab / Kaggle GPU Fine-Tuning Script for 8B Trading LLMs with DPO.

Upload this script along with `feedback_dataset.jsonl` to Google Colab (Free T4 GPU)
or Kaggle GPU to train full 8B LLMs with Unsloth in ~10 minutes.
"""

import os
os.environ["WANDB_DISABLED"] = "true"

import unsloth
from unsloth import FastLanguageModel
from datasets import load_dataset
from transformers import TrainingArguments

try:
    from trl import DPOConfig, DPOTrainer
except ImportError:
    from trl import DPOTrainer
    DPOConfig = None

# 1. Configuration
MODEL_NAME = "unsloth/Meta-Llama-3.1-8B-Instruct-bnb-4bit"
MAX_SEQ_LENGTH = 2048
OUTPUT_DIR = "./fine_tuned_trading_llm"

# Auto-locate dataset path (handles Kaggle input directory and local folder)
DATASET_PATH = "feedback_dataset.jsonl"
if not os.path.exists(DATASET_PATH):
    for root, dirs, files in os.walk("/kaggle/input"):
        if "feedback_dataset.jsonl" in files:
            DATASET_PATH = os.path.join(root, "feedback_dataset.jsonl")
            break

print("=" * 70)
print("🚀 Initializing Unsloth 4-bit QLoRA Model...")
print(f"📂 Dataset location: {DATASET_PATH}")
print("=" * 70)

model, tokenizer = FastLanguageModel.from_pretrained(
    model_name=MODEL_NAME,
    max_seq_length=MAX_SEQ_LENGTH,
    load_in_4bit=True,
)

# 2. Add LoRA Adapters
model = FastLanguageModel.get_peft_model(
    model,
    r=16,
    target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
    lora_alpha=32,
    lora_dropout=0,
    bias="none",
    use_gradient_checkpointing="unsloth",
    random_state=42,
)

# 3. Load & Preprocess Feedback Dataset
print(f"\n📂 Loading dataset from {DATASET_PATH}...")
raw_dataset = load_dataset("json", data_files=DATASET_PATH)

def format_dpo_sample(sample):
    instruction = sample.get("instruction", "Analyze financial news catalyst for Indian equities (NSE).")
    input_text = sample.get("input", "")
    prompt = f"<|im_start|>system\n{instruction}<|im_end|>\n<|im_start|>user\n{input_text}<|im_end|>\n<|im_start|>assistant\n"
    
    # Extract chosen and rejected text
    chosen = sample.get("chosen") or f"Action: {sample.get('predicted_action')} | {sample.get('llm_reasoning')}"
    rejected = sample.get("rejected") or f"Action: AVOID | Flawed catalyst interpretation"

    return {
        "prompt": prompt,
        "chosen": chosen + "<|im_end|>",
        "rejected": rejected + "<|im_end|>",
    }

formatted_dataset = raw_dataset["train"].map(format_dpo_sample)

# 4. Configure Trainer (compatible with all trl / transformers versions)
if DPOConfig is not None:
    training_args = DPOConfig(
        per_device_train_batch_size=2,
        gradient_accumulation_steps=4,
        learning_rate=5e-5,
        num_train_epochs=3,
        beta=0.1,
        logging_steps=5,
        optim="adamw_8bit",
        fp16=True,
        report_to="none",
        output_dir=OUTPUT_DIR,
        save_strategy="epoch",
    )
    trainer = DPOTrainer(
        model=model,
        ref_model=None,
        tokenizer=tokenizer,
        train_dataset=formatted_dataset,
        args=training_args,
    )
else:
    training_args = TrainingArguments(
        per_device_train_batch_size=2,
        gradient_accumulation_steps=4,
        learning_rate=5e-5,
        num_train_epochs=3,
        logging_steps=5,
        optim="adamw_8bit",
        fp16=True,
        report_to="none",
        output_dir=OUTPUT_DIR,
        save_strategy="epoch",
    )
    trainer = DPOTrainer(
        model=model,
        ref_model=None,
        beta=0.1,
        tokenizer=tokenizer,
        train_dataset=formatted_dataset,
        args=training_args,
    )

print("\n⚡ Starting DPO Fine-Tuning (~8–10 minutes on T4 GPU)...")
trainer.train()

# 5. Save Merged Model
print(f"\n💾 Saving fine-tuned model to {OUTPUT_DIR}_merged...")
model.save_pretrained_merged(f"{OUTPUT_DIR}_merged", tokenizer, save_method="merged_16bit")
print("✅ Fine-tuning Complete!")
