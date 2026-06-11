FROM node:22-alpine

WORKDIR /app

# Copy dependency definitions
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy application code
COPY . .

# Seed the SQLite database
RUN npm run seed

# Expose backend port
EXPOSE 3001

# Start the server
CMD ["npm", "start"]
