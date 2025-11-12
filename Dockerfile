FROM node:22.11-alpine

# Install required build tools
RUN apk update && apk add --no-cache make gcc g++ python3 git

WORKDIR /opt/app

# Copy package.json and yarn.lock instead of package-lock.json
COPY package.json yarn.lock ./

# Install dependencies using Yarn
RUN yarn install --frozen-lockfile

# Copy source code
COPY . /opt/app

# Build the app
RUN yarn build

# Ensure Next.js cache dir exists
RUN mkdir -p /opt/app/.next/cache

EXPOSE 3000

CMD ["yarn", "start"]
