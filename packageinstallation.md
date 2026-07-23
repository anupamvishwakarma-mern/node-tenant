# Step 1 — Login (if not already logged in)
npm login

# Step 2 — Publish tenant-core FIRST (dependency of the others)
cd packages\tenant-core
npm publish --access public
cd ..\..

# Step 3 — Publish tenant-mongodb
cd packages\tenant-mongodb
npm publish --access public
cd ..\..

# Step 4 — Publish tenant-mongoose
cd packages\tenant-mongoose
npm publish --access public
cd ..\..


# Mongoose users
npm install @node-tenant/tenant-core @node-tenant/tenant-mongoose mongoose

# Raw MongoDB driver users
npm install @node-tenant/tenant-core @node-tenant/tenant-mongodb mongodb