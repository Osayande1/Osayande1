function ca(n){try{sessionStorage.setItem("archsphere-pending-section",JSON.stringify(n))}catch{}}function za(){try{let n=sessionStorage.getItem("archsphere-pending-section");if(!n)return null;let e=JSON.parse(n);return typeof e?.sectionId==="string"?e:null}catch{return null}}function da(){try{sessionStorage.removeItem("archsphere-pending-section")}catch{}}
export{ca,za,da};
