export interface Slot {index:number;hanzi:string;reading:string|null;alternatives:string[]}
export interface SavedItem {text:string; readings:(string|null)[]; sourceWord:string|null;sourceIndex:number|null;createdMs:number;updatedMs:number}
export interface Session {text:string;index:number;readings:(string|null)[];pinyin:number[];hanzi:number[];channel:'pinyin'|'hanzi'|null;version:number}
export interface AnnotatedText { text:string; syllables:string[] }
export interface Reference {
  examples?:Record<string,AnnotatedText[]>
  meaning?:AnnotatedText
  phrasePinyin?:string
  source?:string
  parts?:{word:AnnotatedText; meaning:AnnotatedText; source?:string}[]
  unavailable?:boolean
}
