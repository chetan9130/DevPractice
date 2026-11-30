# Matching @next line for @cloudflare/sandbox@next
FROM docker.io/cloudflare/sandbox:next

# Ensure Node.js, Python 3, GCC/G++, and OpenJDK are available for DevPractice languages
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    gcc \
    g++ \
    default-jdk-headless \
    && rm -rf /var/lib/apt/lists/*

# Preinstall common Node.js runtime packages for curated debugging challenges (offline-safe)
ENV NODE_PATH=/usr/local/lib/node_modules
RUN npm install -g express@4 jsonwebtoken@9 bcryptjs@2 tsx@4

WORKDIR /workspace
