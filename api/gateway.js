import { waitUntil } from '@vercel/functions'
import handler from '../runtime/share.mjs'
export default {
  fetch(request) {
    return handler.fetch(request, waitUntil)
  },
}
