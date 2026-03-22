# EduBoard AI — Deployment Guide

## Local Development

### Prerequisites
- Node.js 20+
- Docker + Docker Compose
- An OpenAI API key
- AWS account (for S3 recordings)

### Step 1 — Clone and configure
```bash
git clone <your-repo>
cd eduboard
cp .env.example .env
# Fill in all values in .env
```

### Step 2 — Start infrastructure
```bash
docker-compose up -d postgres redis
```

### Step 3 — Install dependencies
```bash
# Install for every service + frontend
for dir in frontend services/auth-service services/user-service services/session-service services/realtime-service services/ai-service services/quiz-service services/storage-service; do
  cd $dir && npm install && cd -
done
```

### Step 4 — Run database migrations
```bash
cd services/auth-service    && npx drizzle-kit push && cd -
cd services/user-service    && npx drizzle-kit push && cd -
cd services/session-service && npx drizzle-kit push && cd -
cd services/ai-service      && npx drizzle-kit push && cd -
cd services/quiz-service    && npx drizzle-kit push && cd -
```

### Step 5 — Start all services
Open 8 terminals or use a process manager:
```bash
# Terminal 1 — Gateway
docker-compose up gateway

# Terminal 2 — Auth service
cd services/auth-service && npm run dev

# Terminal 3 — User service
cd services/user-service && npm run dev

# Terminal 4 — Session service
cd services/session-service && npm run dev

# Terminal 5 — Realtime service
cd services/realtime-service && npm run dev

# Terminal 6 — AI service
cd services/ai-service && npm run dev

# Terminal 7 — Quiz service
cd services/quiz-service && npm run dev

# Terminal 8 — Storage service
cd services/storage-service && npm run dev

# Terminal 9 — Frontend
cd frontend && npm run dev
```

Or run everything at once using concurrently:
```bash
npm install -g concurrently
concurrently \
  "cd services/auth-service && npm run dev" \
  "cd services/user-service && npm run dev" \
  "cd services/session-service && npm run dev" \
  "cd services/realtime-service && npm run dev" \
  "cd services/ai-service && npm run dev" \
  "cd services/quiz-service && npm run dev" \
  "cd services/storage-service && npm run dev" \
  "cd frontend && npm run dev"
```

Open http://localhost:3000 — register your institute, then log in.

---

## Production Deployment — AWS ECS/Fargate

### Prerequisites
- AWS CLI configured
- ECR repositories created for each service
- ECS cluster named `eduboard-prod`
- RDS PostgreSQL instance
- ElastiCache Redis instance

### Step 1 — Set GitHub Secrets
In your GitHub repo Settings → Secrets:
```
AWS_ACCESS_KEY_ID
AWS_SECRET_ACCESS_KEY
AWS_ACCOUNT_ID
```

### Step 2 — Create ECR repositories
```bash
SERVICES=(frontend auth-service user-service session-service realtime-service ai-service quiz-service storage-service)
for svc in "${SERVICES[@]}"; do
  aws ecr create-repository --repository-name eduboard-$svc --region ap-south-1
done
```

### Step 3 — Update .env for production
Replace all localhost URLs with your actual service URLs or internal ECS service discovery names:
```
DATABASE_URL=postgresql://user:pass@your-rds-host:5432/eduboard
REDIS_URL=redis://your-elasticache-host:6379
AUTH_SERVICE_URL=http://auth-service.eduboard.local:4001
# ... etc for each service
NEXT_PUBLIC_API_URL=https://api.yourdomain.com
NEXT_PUBLIC_WS_URL=wss://ws.yourdomain.com
```

### Step 4 — Push to main branch
The GitHub Actions workflow in `infra/ci/deploy.yml` will:
1. Lint and build all services
2. Build Docker images and push to ECR
3. Update each ECS service with the new image

### Step 5 — ECS Task Definitions
Create one task definition per service. Minimum recommended:
| Service | CPU | Memory |
|---------|-----|--------|
| frontend | 256 | 512 MB |
| auth-service | 256 | 512 MB |
| user-service | 256 | 512 MB |
| session-service | 256 | 512 MB |
| realtime-service | 512 | 1 GB |
| ai-service | 512 | 1 GB |
| quiz-service | 256 | 512 MB |
| storage-service | 256 | 512 MB |
| gateway (Nginx) | 256 | 256 MB |

### Step 6 — DNS + SSL
- Point `yourdomain.com` → CloudFront → frontend ECS service
- Point `api.yourdomain.com` → ALB → gateway (port 80)
- Point `ws.yourdomain.com` → NLB → realtime-service (port 4004)
- Use AWS Certificate Manager for SSL certificates

---

## Quick sanity check after deployment

```bash
# Check all service health endpoints
curl https://api.yourdomain.com/health
curl https://api.yourdomain.com/api/auth/health
curl https://api.yourdomain.com/api/sessions/health

# Register an owner account
curl -X POST https://api.yourdomain.com/api/users/orgs \
  -H "Content-Type: application/json" \
  -d '{"name":"My Institute","slug":"my-institute"}'

curl -X POST https://api.yourdomain.com/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Admin","email":"admin@institute.com","password":"password123","role":"owner","organizationId":"<org-id>"}'
```

---

## Environment variable reference

| Variable | Used by | Description |
|---|---|---|
| `DATABASE_URL` | All services with DB | PostgreSQL connection string |
| `REDIS_URL` | auth, session, realtime, quiz | Redis connection string |
| `JWT_SECRET` | auth-service | Sign access tokens |
| `REFRESH_TOKEN_SECRET` | auth-service | Sign refresh tokens |
| `OPENAI_API_KEY` | ai-service | OpenAI API key |
| `AWS_ACCESS_KEY_ID` | storage-service | AWS credentials |
| `AWS_SECRET_ACCESS_KEY` | storage-service | AWS credentials |
| `AWS_REGION` | storage-service | e.g. ap-south-1 |
| `AWS_S3_BUCKET` | storage-service | S3 bucket name |
| `AUTH_SERVICE_URL` | All services | Internal URL of auth-service |
| `SESSION_SERVICE_URL` | realtime-service | Internal URL of session-service |
| `QUIZ_SERVICE_URL` | realtime-service | Internal URL of quiz-service |
| `NEXT_PUBLIC_API_URL` | frontend | Public gateway URL |
| `NEXT_PUBLIC_WS_URL` | frontend | Public WebSocket URL |
