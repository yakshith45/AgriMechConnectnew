# 🌱 AgriMachConnect

### Smart Agricultural Machinery Rental Marketplace

AgriMachConnect is a web-based platform that connects farmers with agricultural machinery owners. Farmers can discover and rent nearby agricultural equipment, while machinery owners can list their equipment, manage booking requests, and communicate with farmers.

The platform aims to make agricultural machinery rental easier, more accessible, and more efficient.

---

## 🚀 Key Features

### 👨‍🌾 Farmer Module
- Farmer registration and login
- Browse available agricultural machinery
- Search and filter machinery by category
- Find nearby machinery using location and map features
- View machinery details, photos, and rental prices
- Check machinery availability
- Send booking requests
- Track booking status
- Contact owners after booking acceptance
- Chat with machinery owners
- Manage profile and saved location

### 🚜 Machinery Owner Module
- Owner registration and login
- Add and manage machinery listings
- Upload machinery photos
- Set rental prices and availability dates
- Manage incoming booking requests
- Accept or reject booking requests
- View booking details
- Communicate with farmers
- Manage active and expired listings

### 🛡️ Admin Module
- Administrative login
- Manage platform information and users
- Review platform activity

*Admin features depend on the functionality enabled in the current project.*

---

## 🛠️ Technologies Used

| Component | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Backend | Node.js |
| Backend Framework | Express.js |
| Database | PostgreSQL |
| Authentication | JWT |
| Maps | OpenStreetMap / Leaflet |
| Development IDE | VS Code / Antigravity |

---

## 📂 Project Structure

```text
AgriMachConnect/
│
├── backend/
│   ├── config/
│   ├── middleware/
│   ├── routes/
│   ├── utils/
│   └── server.js
│
├── frontend/
│   ├── assets/
│   │   ├── css/
│   │   ├── js/
│   │   └── images/
│   ├── pages/
│   │   ├── admin/
│   │   ├── auth/
│   │   ├── farmer/
│   │   ├── owner/
│   │   └── public/
│   └── index.html
│
├── database/
│   ├── schema.sql
│   └── migrations/
│
├── .env.example
└── README.md
```

*Adjust the structure to match the actual folders and filenames in your repository.*

---

## ⚙️ Installation and Setup

### 1. Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

### 2. Open the Project

```bash
cd AgriMachConnect
```

### 3. Install Backend Dependencies

```bash
cd backend
npm install
```

### 4. Configure Environment Variables

Create a `.env` file using the project's `.env.example` file.

Configure the required database connection, authentication secret, and other environment variables.

Example:

```env
PORT=5000
DATABASE_URL=your_postgresql_connection
JWT_SECRET=your_secure_secret
```

Use the exact variable names expected by your backend configuration. Never upload your real `.env` file or passwords to GitHub.

### 5. Configure PostgreSQL

- Install and start PostgreSQL.
- Create the required project database.
- Configure your database credentials.
- Apply the project's database schema and migrations.

**Important:** Review SQL files before running them, especially scripts containing DROP or DELETE statements.

### 6. Start the Backend

```bash
npm start
```

If your `package.json` uses a development script, you can use:

```bash
npm run dev
```

### 7. Open the Frontend

Open the frontend entry page using your configured local server or the project's existing frontend setup.

---

## 🔐 Security

- Passwords should be securely hashed.
- Protected routes should require authentication.
- Role-based access should restrict Farmer and Owner features.
- Admin access should not be available through public registration.
- Sensitive credentials must remain in environment variables.

---

## 🎯 Project Objectives

1. Connect farmers with agricultural machinery owners.
2. Make machinery discovery easier.
3. Simplify machinery booking and availability management.
4. Support location-based machinery discovery.
5. Improve communication between farmers and owners.
6. Promote efficient use of agricultural machinery.

---

## 🔮 Future Enhancements

- AI-based agricultural machinery image verification
- Improved recommendation system
- Online payment integration
- Enhanced analytics and reporting
- Mobile application support

---

## 👨‍💻 Developer

**Project:** AgriMachConnect  
**Repository:** AgriMechConnectnew  
**GitHub:** [Add your GitHub profile link]

---

## 📜 License

This project is developed for educational and academic purposes.

---

⭐ If you find this project useful, consider giving the repository a star!
