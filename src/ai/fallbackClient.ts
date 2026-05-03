export type FallbackResponse={mode:string;intent:string;tone:string[];audience?:string;format?:string;constraints:{key:string;value:string}[];confidence:number};
export interface FallbackClient{enhance(source:string):Promise<FallbackResponse|null>}
export const disabledFallbackClient:FallbackClient={async enhance(){return null;}};
