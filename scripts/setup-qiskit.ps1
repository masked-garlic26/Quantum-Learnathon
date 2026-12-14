# Sets up the isolated Qiskit build tool (quantum/). The app itself never runs Python.
# Usage, from the project folder in Windows PowerShell:
#   powershell -ExecutionPolicy Bypass -File scripts\setup-qiskit.ps1
# Then: .\.venv-qiskit\Scripts\python.exe quantum\generate_shor_artifacts.py
#       .\.venv-qiskit\Scripts\python.exe quantum\verify_shor_artifacts.py
$ErrorActionPreference = "Stop"
$py = $null
foreach ($v in @("3.14", "3.13", "3.12")) {
  & py "-$v" -c "import sys" 2>$null
  if ($LASTEXITCODE -eq 0) { $py = $v; break }
}
if (-not $py) { throw "No Python 3.12 to 3.14 found through the py launcher. Install 64-bit Python from python.org." }
Write-Host "Using Python $py"
& py "-$py" -m venv .venv-qiskit
& .\.venv-qiskit\Scripts\python.exe -m pip install --upgrade pip
& .\.venv-qiskit\Scripts\python.exe -m pip install -r quantum\requirements.txt
& .\.venv-qiskit\Scripts\python.exe -c "import qiskit, qiskit_aer; print(qiskit.__version__, qiskit_aer.__version__)"
