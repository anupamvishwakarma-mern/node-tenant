# Code from the node-tenant videos

These folders are not part of the pnpm workspace. Each one is a small app of its own: run `npm install` inside the folder.

One folder for each video. Each folder has every file shown in that video, and a README with the steps in the same order as the video.

| Folder | Video | Files | Description snippet (characters) |
|---|---|---|---|
| [tenant-mongodb-setup](tenant-mongodb-setup/) | MongoDB | 4 | 542 |
| [tenant-mongoose-setup](tenant-mongoose-setup/) | Mongoose | 7 | 644 |
| [tenant-postgres-setup](tenant-postgres-setup/) | PostgreSQL | 7 | 720 |
| [tenant-mysql-setup](tenant-mysql-setup/) | MySQL | 7 | 712 |
| [tenant-sqlserver-setup](tenant-sqlserver-setup/) | SQL Server | 7 | 727 |
| [tenant-prisma-setup](tenant-prisma-setup/) | Prisma | 9 | 746 |
| [tenant-core-setup](tenant-core-setup/) | tenant-core (every feature) | 14 | 608 |

## How the code was taken out

- **MongoDB, Mongoose, PostgreSQL, MySQL, SQL Server, Prisma:** taken from the code that is typed on screen in the video (the `FILES` object in each `scene.html`). The Mongoose video adds a second part to `models.js` later in the video, so `models.js` here has both parts. `.env` is named `.env.example`, so nobody commits their real password.
- **tenant-core:** a copy of the demo folder that the video ran. The code on screen is the same as these files. It runs in memory, so it needs no database: `npm install`, then `npm start` or `npm test`.

## In the YouTube description

YouTube descriptions can hold only **5000 characters** and do not allow `<` or `>`, and most files have `=>`. So the whole code does not fit. Each folder has `youtube-description-code.txt`: the install command, `tenant.js`, and a link to all the files. The link points to that folder on GitHub (`main` branch).
