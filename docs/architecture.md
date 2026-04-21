# SnapSell Architecture

```mermaid
graph TB
    subgraph DEV["💻 Dev Machine"]
        CODE[Source Code]
        DOCKER_DESKTOP[Docker Desktop]
    end

    subgraph NAS["🖥️ Synology NAS (192.168.2.34)"]
        subgraph WEBSTATION["Web Station"]
            PROXY["Reverse Proxy\n:1332 → :3000"]
        end

        subgraph REGISTRY["Container Manager — registry project"]
            REG["registry:2\n127.0.0.1:5050"]
        end

        subgraph SNAPSELL["Container Manager — snapsell project"]
            NEXT["next-app\n:3000"]
            PG["postgres\n:5432"]
            MINIO["minio\n:9000"]
            REDIS["redis\n:6379"]
            KA["ka-automation\n:4000"]
        end
    end

    subgraph EXTERNAL["☁️ External"]
        CLAUDE["Claude API\n(Anthropic)"]
        KA_WEB["Kleinanzeigen.de"]
    end

    PHONE["📱 iPhone\nhttp://snapsell:1332"]
    BROWSER["🖥️ Browser\nhttp://snapsell:1332"]

    CODE -->|"./scripts/build-images.sh\ndocker build + push"| DOCKER_DESKTOP
    DOCKER_DESKTOP -->|"push :5050"| REG
    CODE -->|"./scripts/deploy.sh\nSynology DSM API"| NAS

    REG -->|"pull 127.0.0.1:5050"| NEXT
    REG -->|"pull 127.0.0.1:5050"| KA

    PHONE --> PROXY
    BROWSER --> PROXY
    PROXY --> NEXT

    NEXT --> PG
    NEXT --> MINIO
    NEXT --> REDIS
    NEXT --> KA
    NEXT -->|"AI analysis\nprice suggestion"| CLAUDE
    KA -->|"browser automation"| KA_WEB

    style DEV fill:#1e3a5f,color:#fff
    style NAS fill:#1a3a2a,color:#fff
    style EXTERNAL fill:#3a1a1a,color:#fff
    style SNAPSELL fill:#0d2b1a,color:#fff
    style REGISTRY fill:#0d1f2b,color:#fff
    style WEBSTATION fill:#2b1a0d,color:#fff
```
