(() => {
 const root=document.documentElement;
 if(matchMedia('(prefers-reduced-motion: reduce)').matches) return;
 root.classList.add('opening');
 function start(){root.classList.remove('opening')}
 const timeout=setTimeout(start,3200);
 addEventListener('DOMContentLoaded',()=>{
   const image=document.querySelector('.hero img');
   image.decode().catch(()=>{}).then(()=>{
     clearTimeout(timeout);
     requestAnimationFrame(()=>requestAnimationFrame(start));
   });
   if (!('IntersectionObserver' in window)) return;
   const observer=new IntersectionObserver(entries=>{
     for(const entry of entries) if(entry.isIntersecting){
       entry.target.classList.remove('waiting');
       observer.unobserve(entry.target);
     }
   },{rootMargin:'0px 0px -5% 0px'});
   document.querySelectorAll('.reveal').forEach(el=>{
     if(el.getBoundingClientRect().top>innerHeight*.92){
       el.classList.add('waiting');observer.observe(el);
     }
   });
 });
})();
