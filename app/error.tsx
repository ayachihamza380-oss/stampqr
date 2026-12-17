'use client';
export default function Error({reset}:{reset:()=>void}){return <><p role="alert">حدث خطأ.</p><button onClick={reset}>إعادة المحاولة</button></>}
