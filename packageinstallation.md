# Step 1 — Login (if not already logged in)
npm login

# Step 2 — Publish each tenants
# Publish tenant-core FIRST (dependency of the others)
cd packages\tenant-core
npm publish --access public
cd ..\..

# Publish tenant-mongodb
cd packages\tenant-mongodb
npm publish --access public
cd ..\..

# Publish tenant-mongoose
cd packages\tenant-mongoose
npm publish --access public
cd ..\..


# Publish tenant-storage-prisma
cd packages\tenant-storage-prisma
npm publish --access public
cd ..\..

# Publish tenant-express
cd packages\tenant-express
npm publish --access public
cd ..\..


# Publish tenant-storage-mongodb
cd packages\tenant-storage-mongodb
npm publish --access public
cd ..\..


# Mongoose users
npm install @node-tenant/tenant-core @node-tenant/tenant-mongoose mongoose

# Raw MongoDB driver users
npm install @node-tenant/tenant-core @node-tenant/tenant-mongodb mongodb


