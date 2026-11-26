import { uuid } from './security.ts'

export function adminIds(value:string|undefined){
  return (value ?? '').split(',').map(id=>id.trim()).filter(id=>uuid.test(id))
}
