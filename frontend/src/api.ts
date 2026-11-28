import {authHeaders} from './auth';
export type RecordType='CHANGE'|'RISK'|'INCIDENT'|'PATCH'|'TICKET'|'ASSET';
export type WorkRecord={id:number;recordKey:string;type:RecordType;title:string;description?:string;status:string;priority:string;service?:string;affectedAsset?:string;owner?:string;requester?:string;createdAt:string;updatedAt:string;dueDate?:string};
export type Page<T>={content:T[];totalElements:number;totalPages:number;number:number;size:number};
const API=(import.meta.env.VITE_API_BASE||'')+'/api/v1';
export async function getRecords(type?:RecordType,search=''):Promise<Page<WorkRecord>>{const q=new URLSearchParams({page:'0',size:'50',sort:'createdAt,desc'});if(type)q.set('type',type);if(search)q.set('search',search);const r=await fetch(`${API}/records?${q}`,{headers:await authHeaders()});if(!r.ok)throw new Error(`API error ${r.status}`);return r.json();}
export async function createRecord(data:Partial<WorkRecord>):Promise<WorkRecord>{const r=await fetch(`${API}/records`,{method:'POST',headers:{'Content-Type':'application/json',...await authHeaders()},body:JSON.stringify(data)});if(!r.ok)throw new Error(`Unable to create record (${r.status})`);return r.json();}
export async function getSummary(){const r=await fetch(`${API}/dashboard/summary`,{headers:await authHeaders()});if(!r.ok)throw new Error('Dashboard API unavailable');return r.json();}
