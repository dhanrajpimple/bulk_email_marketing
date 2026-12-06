import {createDatabase} from './database.js';
const db=await createDatabase();console.log(`Database schema ready (${db.mode}).`);await db.close();
