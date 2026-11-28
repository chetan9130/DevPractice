# Matching @next line for @cloudflare/sandbox@next
FROM docker.io/cloudflare/sandbox:next

# Ensure Node.js, Python 3, GCC/G++, and OpenJDK are available for DevPractice languages
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    gcc \
    g++ \
    default-jdk-headless \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /workspace
