@echo off
setlocal
set "USE_TF=0"
set "TRANSFORMERS_NO_TF=1"
set "HF_HUB_OFFLINE=1"
set "TOKENIZERS_PARALLELISM=false"
cd /d "%~dp0"
echo Starting AgriMachConnect Local CLIP AI Image Verifier on http://127.0.0.1:8001 ...
"C:\Program Files\Python311\python.exe" -u main.py
