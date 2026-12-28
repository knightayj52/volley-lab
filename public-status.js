'use strict';
(()=>{
 const c=deviceSettings.select(window.VOLLEY_GOOGLE);
 const ok=typeof c.clientId==='string'&&/^\d{5,20}-[\w-]+\.apps\.googleusercontent\.com$/.test(c.clientId);
 if(ok&&!c.projectNumber)c.projectNumber=c.clientId.split('-')[0];
 document.getElementById('publicState').textContent=!ok?'현재 기기별 연결 방식입니다.':
  deviceSettings.valid(c)?'공통 로그인과 Drive 선택기 설정이 있습니다.':
  '공통 로그인 설정이 있습니다. 앱에서 보관한 영상과 분석을 이용할 수 있습니다. Picker 설정은 없거나 형식을 확인해야 합니다.';
})();
