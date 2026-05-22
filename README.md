# 🛡️ Data Leak Visualizer 
**By TeamForge AI** | **HackFusion 2K26 Submission** **Track:** Software / Web / App Development (Vibe Coding)

![System Status](https://img.shields.io/badge/System-Online-00f5d4?style=for-the-badge)
![Tech Stack](https://img.shields.io/badge/Stack-Node.js_|_Puppeteer_|_Vanilla_JS-0066ff?style=for-the-badge)

## 📌 Project Overview
The **Data Leak Visualizer** is a contextual, real-time forensic sandbox that exposes invisible data leaks and background tracking. 

### The Problem: "Alarm Fatigue"
Modern websites and mobile apps silently extract sensitive user data in the background. Traditional privacy scanners flag *all* data movement as a threat (even safe actions like logging into your own account). Because of these false positives, users experience "Alarm Fatigue" and ignore warnings, allowing actual data theft to happen unchecked. 

### The Solution: Context-Aware Intelligence
We built a dual-engine forensic sandbox (Web & APK) that acts as a "Man-in-the-Middle." Instead of just looking for data, it analyzes the **relationship** of the data. If a password goes to its primary server, it's flagged as a safe login. If that password is intercepted going to an unknown third-party domain, it is immediately flagged as a **Critical Exfiltration**. 

---

## ✨ Core Features
* 🌐 **Real-Time Web Sandbox:** Launches an isolated, incognito Chrome session to intercept background API calls and network requests.
* 🧠 **Context-Aware Scoring:** Mathematically differentiates between benign first-party functional data and malicious third-party trackers.
* 🔓 **Payload Decryption:** Automatically intercepts and decodes Base64 and JSON payloads to reveal hidden data exfiltration.
* 📱 **APK Manifest Inspector:** Performs static analysis on Android apps to detect invasive permissions and "Suspicious Combos" (e.g., Camera + Internet).
* 🗣️ **Human-Readable Forensics:** Translates complex JSON network packets into plain-English sentences for average users.

---

## 💻 Technology Stack
We intentionally avoided heavy frameworks to ensure maximum performance and zero lag during deep packet inspection.
* **Frontend:** HTML5, CSS3, Vanilla JavaScript (Featuring a custom canvas-based dark-mode UI).
* **Backend:** Node.js, Express.js.
* **Interception Engine:** Puppeteer (Headless Chrome Automation via DevTools Protocol).
* **APK Parsing:** `adbkit-apkreader`, `multer` (for secure, temporary file handling).

---

## ⚙️ Setup Instructions
Want to run the Data Leak Visualizer locally? Follow these steps:

**1. Clone the repository**
```bash
git clone [https://github.com/YourUsername/Data-Leak-Visualizer.git](https://github.com/YourUsername/Data-Leak-Visualizer.git)
cd Data-Leak-Visualizer
```

**2. Install dependencies**
```bash
npm install express puppeteer cors multer adbkit-apkreader
```

**3. Start the forensic engine**
```bash
node server.js
```
*You should see `✅ Server active on Port 5000` in your terminal.*

**4. Launch the Dashboard**
Open `index.html` in your favorite browser to access the landing page, or go directly to `analyzer.html` to start scanning.

---

## 🎯 How to Use
1. **Web Mode:** Click "Website Analysis", enter any URL (e.g., `https://amazon.com`), and click Analyze. The system will launch a headless browser, monitor background traffic for 15 seconds, and generate a forensic report.
2. **APK Mode:** Click "APK Analysis", upload any Android `.apk` file, and let the static analyzer inspect the manifest for dangerous permissions and combinations.

---

## 👥 Point of Contact (TeamForge AI)
We are a team dedicated to building intelligent digital infrastructure.
* **Lokesh** - Frontend UI/UX & Dashboard Design
* **Akshay Kumar Pilli** - Backend Developer / Architecture
* **Rakesh** - System Integration & Data Pipeline
* **Contact:** - lokeshloke9963@gmailcom
