// The existing public Firebase client module is copied verbatim from the
// controller's repository by the installer. No credentials or new rules here.
// The only database operation is a subscription to the existing third screen.
const router=window.PairPortraitRouter.mount(document,location);
let unsubscribe=null,authPending=false;
try{
 const {db,auth,ref,onValue,onAuthStateChanged,signInAnonymously}=await import('/existing-firebase.js');
 onAuthStateChanged(auth,user=>{
   if(unsubscribe){unsubscribe();unsubscribe=null;}
   if(user){
     authPending=false;
     unsubscribe=onValue(ref(db,'screens/third'),snap=>router.receive(snap.val()),()=>router.disconnected());
   } else if(!authPending){
     authPending=true;router.disconnected();
     signInAnonymously(auth).catch(()=>{authPending=false;router.disconnected()});
   }
 },()=>router.disconnected());
 addEventListener('pagehide',()=>{if(unsubscribe)unsubscribe()},{once:true});
}catch{router.disconnected()}
