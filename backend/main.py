from fastapi import FastAPI, Request, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from transformers import (
    AutoModelForCausalLM,
    AutoTokenizer,
    pipeline,
    BitsAndBytesConfig,
)
from peft import PeftModel
from pydantic import BaseModel
import torch
print(torch.cuda.is_available())
import easyocr
reader = easyocr.Reader(['en', 'id'], gpu=False)
import shutil
import os
import json
import random
from huggingface_hub import login
from dotenv import load_dotenv
load_dotenv()

api_key = os.getenv("API_KEY")
login(token=api_key)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Static & templates
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")

# Load questions once at startup
questions_path = os.path.join("static", "questions.json")
with open(questions_path, "r", encoding="utf-8") as f:
    all_questions = json.load(f)

bnb_config = BitsAndBytesConfig(
    load_in_4bit=True,
    bnb_4bit_quant_type="nf4",
    bnb_4bit_compute_dtype=torch.bfloat16,
    bnb_4bit_use_double_quant=True,
)

model_name = "mistralai/Mistral-7B-v0.1"

base_model = AutoModelForCausalLM.from_pretrained(
    model_name,
    quantization_config=bnb_config,
    device_map={'': torch.cuda.current_device()},
)

model_path = "static/model"
tokenizer_path = "static/tokenizer"
model = PeftModel.from_pretrained(base_model, model_path)
model = model.merge_and_unload()
tokenizer = AutoTokenizer.from_pretrained(tokenizer_path,local_files_only=True)

pipe = pipeline(
    task="text-generation",
    model=model,
    tokenizer=tokenizer,
    torch_dtype=torch.bfloat16,
     device_map={'': torch.cuda.current_device()},
)

class QuestionInput(BaseModel):
    question: str

@app.post("/generate-answer")
async def generate_answer(data: QuestionInput):
    # Prepare prompt
    prompt = f"""[INST]
Solve the following math word problem by providing a step-by-step rationale. Conclude your response with the final answer.

Question: {data.question}
[/INST]
"""
    # Generate response
    result = pipe(
        prompt,
        max_new_tokens=100,
        do_sample=True,
        temperature=0.7,
        top_p=0.9,
    )

    # Parse output
    full_output = result[0]["generated_text"]
    generated = full_output.split("[/INST]")[-1].strip()
    
    return {"answer": generated}


@app.get("/random-question")
async def get_random_question():
    question = random.choice(all_questions)
    # Only return necessary parts (hide answer/rationale)
    return {
        "question": question["question"],
        "options": question["options"],
        "correct": question["correct"],
        "rationale": question["rationale"],
    }

@app.post("/upload-image")
async def upload_image(file: UploadFile = File(...)):
    temp_file_path = f"temp_{file.filename}"

    # Simpan file sementara
    with open(temp_file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    # OCR menggunakan EasyOCR
    results = reader.readtext(temp_file_path)

    # Ambil hanya teks dari hasil OCR
    extracted_texts = [text[1] for text in results]

    # Hapus file sementara
    os.remove(temp_file_path)
    
    # Prepare prompt
    prompt = f"""[INST]
Solve the following math word problem by providing a step-by-step rationale. Conclude your response with the final answer chosen from the options.

Question: {extracted_texts}
[/INST]
"""
    # Generate response
    result = pipe(
        prompt,
        max_new_tokens=100,
        do_sample=True,
        temperature=0.7,
        top_p=0.9,
    )

    # Parse output
    full_output = result[0]["generated_text"]
    generated = full_output.split("[/INST]")[-1].strip()

    return {"text": extracted_texts, "answer":generated}
