# 🍱 MealMate — Smart Tiffin Delivery & Management System

<div align="center">

[![Django](https://img.shields.io/badge/Django-5.1-092E20?style=for-the-badge&logo=django&logoColor=white)](https://www.djangoproject.com/)
[![React](https://img.shields.io/badge/React-18.3-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://reactjs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-7.0-DC382D?style=for-the-badge&logo=redis&logoColor=white)](https://redis.io/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![License](https://img.shields.io/badge/License-MIT-22c55e?style=for-the-badge)](LICENSE)

> **A full-stack, real-time tiffin delivery & meal subscription platform connecting Customers, Vendors, Delivery Partners and Admins — all in one system.**

[🚀 Features](#-features) · [🛠️ Tech Stack](#️-tech-stack) · [⚙️ Setup](#️-local-setup) · [🐳 Docker](#-docker-setup) · [📡 API Docs](#-api-endpoints) · [📸 Screenshots](#-screenshots)

</div>

---

## 📖 About the Project

**MealMate** is a production-ready, microservice-inspired tiffin delivery platform built for the Indian market. It handles the complete lifecycle of a tiffin order — from customer subscription and vendor menu management, to real-time delivery tracking and admin analytics — all driven by a modern Django REST + React architecture with live WebSocket updates.

---

## ✨ Features

### 🔐 Multi-Role Authentication & Access Control
- **Role-Based Portals** — Separate, tailored dashboards for **Customers**, **Vendors**, **Delivery Agents**, and **System Admins**
- **JWT Security** — Stateless token authentication via `SimpleJWT` with automatic refresh token rotation

### 🍱 Customer Experience
- Browse tiffin menus and subscribe to **daily / weekly / monthly** meal plans
- Place one-time orders or customize subscriptions (Veg / Non-Veg, spice levels, add-ons)
- Save multiple delivery addresses and view full order history

### 👩‍🍳 Vendor & Kitchen Dashboard
- **Live Order Queue** — Real-time updates as new orders arrive via WebSockets
- **Dynamic Menu Management** — Update daily menus, pricing, and availability on the fly
- **Demand Analytics** — AI-powered daily tiffin prep forecasting to eliminate food waste

### 🚴 Delivery Partner App
- **Live Dispatch Board** — View all assigned orders with routes
- **One-click Status Updates** — Picked Up → In Transit → Delivered

### ⚡ Real-Time Engine
- **WebSockets via Django Channels** — Live dashboard updates without page refresh
- **Automated Email Alerts** — Triggered on every order state transition (Dispatched / Delivered)
- **System Analytics** — Revenue metrics, active user counts, top providers, system health

### 🤖 Machine Learning
- Demand forecasting with **Ridge Regression** (scikit-learn + pandas)
- Logistic regression for order priority classification

---

## 🛠️ Tech Stack

| Layer | Technology | Purpose |
|:---|:---|:---|
| **Frontend** | React 18 + Vite | Fast SPA with glassmorphism UI |
| | React Router DOM v6 | Client-side dynamic routing |
| | Vanilla CSS / CSS Modules | Custom design system |
| **Backend** | Django 5.1 + DRF | Scalable REST API |
| | Django Channels + Daphne | WebSockets & ASGI |
| | SimpleJWT | Secure JWT authentication |
| **Database** | PostgreSQL 16 | Primary relational database |
| | Redis 7 + django-redis | Caching & channel layer |
| **ML** | scikit-learn + pandas + numpy | Demand forecasting models |
| **DevOps** | Docker + Docker Compose | One-command containerized deployment |
| | Gunicorn / Daphne | WSGI & ASGI production servers |
| | WhiteNoise | Static asset serving |

---

## 📁 Project Structure

```
MealMate/
├── backend/                        # Django REST API & WebSockets
│   ├── core/                       # Models, Views, Serializers, Signals, Consumers
│   │   ├── models.py               # User, Order, Menu, Subscription models
│   │   ├── views.py                # All API view logic
│   │   ├── serializers.py          # DRF serializers
│   │   ├── consumers.py            # WebSocket consumers
│   │   ├── signals.py              # Auto-email triggers on order events
│   │   └── tests.py                # Full test suite
│   ├── tiffin_backend/             # Project config (Settings, ASGI, URLs)
│   ├── requirements.txt            # Python dependencies
│   ├── manage.py                   # Django CLI
│   └── Dockerfile
├── frontend/                       # React SPA (Vite)
│   ├── src/                        # Components, pages, context, styles
│   ├── public/                     # Static assets & icons
│   ├── vite.config.js              # Vite bundler config
│   ├── package.json
│   └── Dockerfile
├── docker-compose.yml              # Full stack orchestration
├── .env.example                    # Environment variables template
└── README.md
```

---

## ⚙️ Local Setup

### Prerequisites
- Python 3.11+
- Node.js 18+
- PostgreSQL 16
- Redis 7

### 1️⃣ Clone the Repository

```bash
git clone https://github.com/Varshil0611/-MealMate-Smart-Tiffin-Delivery-Management-System.git
cd -MealMate-Smart-Tiffin-Delivery-Management-System
```

### 2️⃣ Configure Environment Variables

```bash
cp .env.example .env
```

Edit `.env` with your values:

```env
# Django
DJANGO_SECRET_KEY=your-long-random-secret-key
DJANGO_DEBUG=True
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1

# PostgreSQL
POSTGRES_DB=tiffin_db
POSTGRES_USER=tiffin_user
POSTGRES_PASSWORD=tiffin_pass_2024

# Redis
REDIS_PASSWORD=redis_pass_2024

# Frontend
VITE_API_URL=http://localhost:8000/api
```

### 3️⃣ Backend Setup (Django)

```bash
cd backend

# Create & activate virtual environment
python -m venv .venv
.venv\Scripts\activate        # Windows
# source .venv/bin/activate   # macOS/Linux

# Install dependencies
pip install -r requirements.txt

# Apply database migrations
python manage.py migrate

# Seed initial admin account
python manage.py seed_admin

# Start development server
python manage.py runserver 8000
```

### 4️⃣ Frontend Setup (React + Vite)

```bash
cd frontend

# Install Node modules
npm install

# Start Vite dev server
npm run dev
```

🌐 Open **http://localhost:5173** in your browser.

---

## 🐳 Docker Setup

The easiest way to run the complete stack (PostgreSQL + Redis + Django + React):

```bash
# Copy env file
cp .env.example .env

# Build and start all services
docker-compose up --build -d

# Check running containers
docker-compose ps

# Stop all services
docker-compose down
```

| Service | URL |
|:---|:---|
| Frontend UI | http://localhost:5173 |
| Backend API | http://localhost:8000/api/ |
| Django Admin | http://localhost:8000/admin/ |

---

## 📡 API Endpoints

| Method | Endpoint | Description | Auth |
|:---|:---|:---|:---|
| `POST` | `/api/auth/token/` | Get JWT access & refresh token | ❌ |
| `POST` | `/api/auth/register/` | Register new user | ❌ |
| `POST` | `/api/auth/token/refresh/` | Refresh access token | ❌ |
| `GET` | `/api/customer/menu/` | Fetch active tiffin menus | ✅ |
| `POST` | `/api/customer/orders/` | Place a new order / subscription | ✅ |
| `GET` | `/api/customer/orders/` | View order history | ✅ |
| `GET` | `/api/vendor/orders/` | Live kitchen queue for vendors | ✅ Vendor |
| `PATCH` | `/api/orders/:id/status/` | Update order state | ✅ |
| `GET` | `/api/admin/dashboard/` | System metrics & revenue | ✅ Admin |

> Full API documentation available via Django's browsable API at `http://localhost:8000/api/`

---

## 🔑 Default Credentials (after `seed_admin`)

| Role | Username | Password |
|:---|:---|:---|
| Admin | `admin` | `Admin@1234` |

> ⚠️ Change these immediately in any non-development environment.

---

## 🧪 Running Tests

```bash
cd backend
python manage.py test core
```

---

## 🤝 Contributing

Contributions are welcome! Please follow these steps:

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Commit your changes: `git commit -m "feat: add your feature"`
4. Push to your branch: `git push origin feature/your-feature`
5. Open a Pull Request

---

## 📝 License

This project is open-source and available under the [MIT License](LICENSE).

---

<div align="center">

Made with ❤️ | MealMate Team

</div>
