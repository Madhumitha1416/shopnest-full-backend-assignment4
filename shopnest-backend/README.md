# ShopNest Full Backend

Module End Assignment 4: a REST API for an e-commerce store built with **Node.js, Express, MongoDB Atlas, Mongoose, JWT and bcrypt**, ready for **Render** deployment and a **React (Vite) frontend** on localhost or Netlify.

## Features

- **Products**: list, filter by `category` and `maxPrice`, get by ID, create, update, delete (writes are admin only)
- **Authentication**: registration, bcrypt password hashing, login, JWT generation, `GET /api/auth/me`
- **Authorization**: `protect` (JWT) and `adminOnly` (role) middleware; public registration can **never** create an admin
- **Orders**: create (server-side price and `totalAmount` calculation, stock reservation), list own orders (user details populated), get by ID (owner or admin), list all (admin), update status (admin only)
- **Error handling**: global error middleware with structured JSON; handles Mongoose validation errors, invalid IDs, duplicate emails (409), JWT errors (401), forbidden (403), malformed JSON, unknown routes (404)
- **Config**: `.env` support, CORS for `http://localhost:5173` plus any origins in `CLIENT_URL`, Helmet security headers, rate limiting on `/api/auth`
- **Health check**: `GET /api/health`

## Technologies

Node.js 18+, Express 4, Mongoose 8, MongoDB Atlas, jsonwebtoken, bcrypt, cors, helmet, express-rate-limit, dotenv, nodemon (dev).

## Folder structure

```
shopnest-backend/
├── config/db.js
├── controllers/        authController.js  productController.js  orderController.js
├── middleware/         authMiddleware.js  adminMiddleware.js    errorMiddleware.js
├── models/             User.js  Product.js  Order.js
├── routes/             authRoutes.js  productRoutes.js  orderRoutes.js
├── scripts/createAdmin.js
├── utils/              ApiError.js  asyncHandler.js  validators.js
├── .env.example
├── .gitignore
├── package.json
├── server.js
├── ShopNest_Postman_Collection.json
└── README.md
```

## Installation

```bash
cd shopnest-backend
npm install
cp .env.example .env      # Windows: copy .env.example .env
# edit .env with your real values
npm run dev               # development with auto-reload
npm start                 # production
```

| Command | Purpose |
|---|---|
| `npm install` | Install dependencies |
| `npm run dev` | Start with nodemon |
| `npm start` | Start with node |
| `npm run create-admin` | Create (or promote) the first admin account |

The server runs at `http://localhost:5000` by default. Check `http://localhost:5000/api/health`.

## MongoDB Atlas configuration

1. Create a free account at https://www.mongodb.com/atlas and create a **free (M0) cluster**.
2. **Database Access** → *Add New Database User* → username and password (use a strong password; avoid `@ : / ?` or URL-encode them).
3. **Network Access** → *Add IP Address*. For local development add your current IP. For Render, add `0.0.0.0/0` (allow from anywhere), since Render's outbound IPs change; protect the database with a strong password.
4. **Database** → *Connect* → *Drivers* → copy the connection string and put it in `.env` as `MONGO_URI`, replacing the placeholders and adding the database name `shopnest` before the `?`:
   `mongodb+srv://<db_username>:<db_password>@cluster0.xxxxx.mongodb.net/shopnest?retryWrites=true&w=majority`

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `PORT` | no | Server port (default 5000; Render sets it automatically) |
| `MONGO_URI` | yes | MongoDB Atlas connection string |
| `JWT_SECRET` | yes | Long random secret for signing tokens |
| `CLIENT_URL` | no | Allowed frontend origin(s), comma separated, e.g. `http://localhost:5173,https://your-app.netlify.app` |
| `JWT_EXPIRES_IN` | no | Token lifetime (default `7d`) |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | only for `create-admin` | Credentials of the first admin |

Generate a strong secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

`.env` is listed in `.gitignore`; never commit it. Only `.env.example` (placeholders) is committed.

## Creating the first admin account securely

Registration always creates a normal `user`; a `role` field in the request body is ignored. The first admin is created **outside the API**, directly against the database:

1. Put these in your local `.env` (or in the shell):
   ```
   ADMIN_NAME=Shop Admin
   ADMIN_EMAIL=you@example.com
   ADMIN_PASSWORD=a-strong-password-123
   ```
2. Run `npm run create-admin`. If the email already exists, that user is promoted to admin; otherwise a new admin is created (password hashed with bcrypt).
3. **Remove the `ADMIN_*` values from `.env` afterwards.**
4. Log in through `POST /api/auth/login` to get the admin JWT.

Alternative: register a normal user, then in Atlas open *Browse Collections → shopnest → users*, edit that document and change `role` to `admin`.

To create the admin in production, run the same script locally with the production `MONGO_URI`, or run it from the Render shell.

## API documentation

Base URL: `http://localhost:5000`. Protected routes need the header `Authorization: Bearer <token>`.
Success responses look like `{ "success": true, "data": ... }`; errors look like `{ "success": false, "message": "...", "errors": [...] }`.

### Health
| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/api/health` | Public | Server and DB status |

### Auth
| Method | Endpoint | Access | Body |
|---|---|---|---|
| POST | `/api/auth/register` | Public | `{ "name", "email", "password" (min 8) }` → 201, returns user and token |
| POST | `/api/auth/login` | Public | `{ "email", "password" }` → 200, returns user and token |
| GET | `/api/auth/me` | Logged in | Current user |

### Products
| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/api/products` | Public | All products. Optional `?category=electronics` and/or `?maxPrice=2000` |
| GET | `/api/products/category/:category` | Public | Products of one category (case-insensitive) |
| GET | `/api/products/:id` | Public | One product |
| POST | `/api/products` | Admin | `{ "name", "price", "category", "description"?, "image"?, "stock"? }` → 201 |
| PUT | `/api/products/:id` | Admin | Any subset of the fields above |
| DELETE | `/api/products/:id` | Admin | Delete product |

`stock` defaults to 100 when omitted.

### Orders
| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/api/orders` | Logged in | `{ "items": [{ "product": "<id>", "quantity": 2 }], "shippingAddress": { "address", "city", "postalCode", "country" } }` (shippingAddress optional) |
| GET | `/api/orders/my` (alias `/api/orders/myorders`) | Logged in | Your orders, with `user` populated (name, email) |
| GET | `/api/orders/:id` | Owner or admin | One order |
| GET | `/api/orders` | Admin | All orders |
| PUT or PATCH | `/api/orders/:id/status` | Admin | `{ "status": "Pending \| Processing \| Shipped \| Delivered \| Cancelled" }` |

Order rules: prices and `totalAmount` are always calculated on the server from the database (any client price is ignored); quantities must be whole numbers 1–100; stock is reserved atomically and returned if the order is cancelled; delivered or cancelled orders cannot change status again.

### HTTP status codes used
200 OK, 201 Created, 400 validation / invalid ID / bad JSON, 401 missing or invalid token / bad login, 403 not admin or not the order owner, 404 not found, 409 duplicate email, 429 too many auth attempts, 500 unexpected error.

## Postman testing

1. Import `ShopNest_Postman_Collection.json` (Postman → Import).
2. The collection variables hold `baseUrl` (default `http://localhost:5000`), test credentials, and tokens. Set `adminEmail` and `adminPassword` to the admin you created, and change `baseUrl` to your Render URL when testing production.
3. Run in order: **Register User → Login User → Login Admin → Create Product (saves `productId`) → Create Order (saves `orderId`) → Update Order Status**, then the **Error Test Cases** folder. Login requests store the JWT automatically in `userToken` / `adminToken` (and `token`), and protected requests use `Bearer {{...}}`.
4. Run **Delete Product** after the order requests. The *Create Order – Insufficient Stock* error test assumes the product stock is below 100.
5. Every request includes example success and error responses and basic test scripts.

## GitHub upload

```bash
cd shopnest-backend
git init
git add .
git status            # confirm .env and node_modules are NOT listed
git commit -m "ShopNest full backend - Module End Assignment 4"
git branch -M main
git remote add origin https://github.com/<your-username>/shopnest-backend.git
git push -u origin main
```

Create the empty repository on GitHub first (do not add a README there).

## Render deployment

1. Push the project to GitHub.
2. On https://render.com choose **New → Web Service**, connect the GitHub repo.
3. Settings: **Runtime** Node, **Build Command** `npm install`, **Start Command** `npm start`.
4. Under **Environment**, add `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL` (your Netlify URL, e.g. `https://your-shopnest.netlify.app`; comma separate several) and optionally `NODE_ENV=production`. Do not set `PORT`; Render provides it.
5. In Atlas Network Access allow `0.0.0.0/0` (see above).
6. Deploy, then open `https://<your-service>.onrender.com/api/health`. Free instances sleep when idle, so the first request after a pause can take about a minute.

## React frontend connection

In the React (Vite) project create `.env`:

```
VITE_API_URL=http://localhost:5000
```

and for Netlify set `VITE_API_URL=https://<your-service>.onrender.com` in the site's environment variables. Example with Axios:

```js
import axios from 'axios';

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// login
const { data } = await api.post('/api/auth/login', { email, password });
localStorage.setItem('token', data.data.token);

// products with filters
const res = await api.get('/api/products', { params: { category: 'electronics', maxPrice: 2000 } });
```

The product list is in `res.data.data`. CORS already allows `http://localhost:5173`, and your deployed Netlify URL once it is in `CLIENT_URL` (no trailing path needed).
