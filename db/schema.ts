import {sqliteTable,text,integer} from 'drizzle-orm/sqlite-core'
export const records=sqliteTable('records',{id:text('id').primaryKey(),value:text('value').notNull(),revision:integer('revision').notNull().default(0)})
