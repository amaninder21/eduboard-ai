# EduBoard AI — Production Microservices

## Architecture

```
eduboard/
├── frontend/                  # Next.js 15 — port 3000
├── gateway/                   # Nginx reverse proxy — port 80/443
├── services/
│   ├── auth-service/          # JWT, RBAC, sessions — port 4001
│   ├── user-service/          # Users, orgs, multi-tenancy — port 4002
│   ├── session-service/       # Live session CRUD & lifecycle — port 4003
│   ├── realtime-service/      # WebSocket, Yjs, tldraw sync — port 4004
│   ├── ai-service/            # OpenAI GPT-4o, RAG pipelines — port 4005
│   ├── quiz-service/          # Quiz CRUD, scoring, results — port 4006
│   └── storage-service/       # AWS S3, recordings, uploads — port 4007
└── infra/
    ├── docker/                # Dockerfiles per service
    └── ci/                    # GitHub Actions workflows
```

## Communication Patterns
- **Sync (HTTP REST)**: Gateway → Services, Service → Service for blocking calls
- **Async (Redis pub/sub)**: Non-blocking events (session ended → notify → analytics)
- **WebSocket**: Frontend ↔ Realtime service only (never hits other services directly)

## Running locally
```bash
cp .env.example .env          # fill in secrets
docker-compose up -d          # postgres + redis
npm run dev                   # starts all services + frontend concurrently
```

## Service ports
| Service       | Port |
|---------------|------|
| Frontend      | 3000 |
| Gateway       | 8080 |
| Auth          | 4001 |
| User          | 4002 |
| Session       | 4003 |
| Realtime (WS) | 4004 |
| AI            | 4005 |
| Quiz          | 4006 |
| Storage       | 4007 |
