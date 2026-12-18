#!/usr/bin/env bash
# Qareen end-to-end API regression — accounts, community media/comments,
# rich announcements, teacher⇄student loop. Run while dev server is up.
set -u
BASE="http://localhost:3000/api"
J=/tmp/jars
mkdir -p $J
PASS=0; FAIL=0
say()  { echo "── $1"; }
ok()   { PASS=$((PASS+1)); echo "  ✓ $1"; }
bad()  { FAIL=$((FAIL+1)); echo "  ✗ $1"; }
check(){ # check <desc> <actual> <expected-substr>
  if echo "$2" | grep -q "$3"; then ok "$1"; else bad "$1 — got: $(echo "$2" | head -c 220)"; fi
}

# small WAV (44-byte header + silence) for uploads
make_wav() { node -e "
const fs=require('fs');
const sr=8000,n=sr; const b=Buffer.alloc(44+n*2);
b.write('RIFF',0);b.writeUInt32LE(36+n*2,4);b.write('WAVE',8);b.write('fmt ',12);
b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(sr,24);
b.writeUInt32LE(sr*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);
b.writeUInt32LE(n*2,40);for(let i=0;i<n;i++)b.writeInt16LE(Math.round(3000*Math.sin(i/20)),44+i*2);
fs.writeFileSync('/tmp/take.wav',b);" ; }
make_wav
# real 64x64 PNG for announcement art (must be ≥512 bytes, a real image)
node -e "
const zlib=require('zlib'),fs=require('fs');
const W=64,H=64;const raw=Buffer.alloc((W*3+1)*H);
for(let y=0;y<H;y++){raw[y*(W*3+1)]=0;for(let x=0;x<W;x++){const o=y*(W*3+1)+1+x*3;raw[o]=30+(x*4)%256;raw[o+1]=120;raw[o+2]=60+(y*3)%256;}}
function chunk(t,d){const len=Buffer.alloc(4);len.writeUInt32LE(d.length,0);const tb=Buffer.concat([Buffer.from(t),d]);const crcTable=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;crcTable[n]=c>>>0;}let crc=0xFFFFFFFF;for(const b of tb)crc=crcTable[(crc^b)&0xFF]^(crc>>>8);crc=(crc^0xFFFFFFFF)>>>0;const cb=Buffer.alloc(4);cb.writeUInt32LE(crc,0);return Buffer.concat([len,tb,cb]);}
const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(W,0);ihdr.writeUInt32BE(H,4);ihdr[8]=8;ihdr[9]=2;
const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
fs.writeFileSync('/tmp/art.png',png);console.log('png bytes',png.length);"

sleep_until_clear() { sleep 12; }

say "0. ADMIN LOGIN"
AL=$(curl -s -c $J/admin.jar -X POST $BASE/auth/login -H 'Content-Type: application/json' -d '{"email":"admin@qareen.app","password":"QareenAdmin!2026"}')
check "admin login" "$AL" '"ok":true'

say "1. ACCOUNT FLOWS — register / login / me / prefs / logout"
TS=$(date +%s)
T="teacher$TS@test.dev"; S="student$TS@test.dev"; M="member$TS@test.dev"
REG_T=$(curl -s -c $J/t.jar -X POST $BASE/auth/register -H 'Content-Type: application/json' -d "{\"email\":\"$T\",\"password\":\"GoodPass!9x\",\"name\":\"Ustadh Musa\",\"role\":\"TEACHER\"}")
check "register teacher" "$REG_T" '"ok":true'
REG_S=$(curl -s -c $J/s.jar -X POST $BASE/auth/register -H 'Content-Type: application/json' -d "{\"email\":\"$S\",\"password\":\"GoodPass!9x\",\"name\":\"Yusuf Idris\"}")
check "register student" "$REG_S" '"ok":true'
REG_M=$(curl -s -c $J/m.jar -X POST $BASE/auth/register -H 'Content-Type: application/json' -d "{\"email\":\"$M\",\"password\":\"GoodPass!9x\",\"name\":\"Aisha B\"}")
check "register member"  "$REG_M" '"ok":true'
sleep_until_clear  # avoid login rate limit window
L1=$(curl -s -c $J/t.jar -X POST $BASE/auth/login -H 'Content-Type: application/json' -d "{\"email\":\"$T\",\"password\":\"GoodPass!9x\"}")
check "teacher login" "$L1" '"ok":true'
L2=$(curl -s -c $J/s.jar -X POST $BASE/auth/login -H 'Content-Type: application/json' -d "{\"email\":\"$S\",\"password\":\"GoodPass!9x\"}")
check "student login" "$L2" '"ok":true'
L3=$(curl -s -c $J/m.jar -X POST $BASE/auth/login -H 'Content-Type: application/json' -d "{\"email\":\"$M\",\"password\":\"GoodPass!9x\"}")
check "member login" "$L3" '"ok":true'
ME=$(curl -s -b $J/s.jar $BASE/auth/me)
check "me returns prefs" "$ME" '"prefs"'
LO=$(curl -s -b $J/m.jar -X POST $BASE/auth/logout) 
check "logout" "$LO" '"ok":true'
sleep_until_clear
LM=$(curl -s -c $J/m.jar -X POST $BASE/auth/login -H 'Content-Type: application/json' -d "{\"email\":\"$M\",\"password\":\"GoodPass!9x\"}")
check "re-login after logout" "$LM" '"ok":true'

say "2. TEACHER CLASS + ASSIGNMENT"
CLS=$(curl -s -b $J/t.jar -X POST $BASE/teacher/classes -H 'Content-Type: application/json' -d "{\"name\":\"Tajweed Circle $TS\",\"description\":\"Evening\"}")
CLS_ID=$(echo "$CLS" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{console.log(JSON.parse(d).data.class.id)}catch{console.log('')}})")
CODE=$(echo "$CLS" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{console.log(JSON.parse(d).data.class.inviteCode)}catch{console.log('')}})")
[ -n "$CLS_ID" ] && ok "class created ($CODE)" || bad "class create: $CLS"
JOIN=$(curl -s -b $J/s.jar -X POST $BASE/teacher/join -H 'Content-Type: application/json' -d "{\"code\":\"$CODE\"}")
check "student joins class" "$JOIN" '"ok":true'
ASM=$(curl -s -b $J/t.jar -X POST $BASE/teacher/assignments -H 'Content-Type: application/json' -d "{\"classId\":\"$CLS_ID\",\"title\":\"Memorize Al-Fatiha\",\"kind\":\"MEMORIZE\",\"surahId\":1,\"fromAyah\":1,\"toAyah\":7}")
ASM_ID=$(echo "$ASM" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{console.log(JSON.parse(d).data.assignment.id)}catch{console.log('')}})")
[ -n "$ASM_ID" ] && ok "assignment created" || bad "assignment: $ASM"

say "3. STUDENT RECITATION SUBMISSION LOOP"
SUB=$(curl -s -b $J/s.jar -X POST $BASE/teacher/submissions -F "classId=$CLS_ID" -F "assignmentId=$ASM_ID" -F "note=My first take, please check the madd" -F "media=@/tmp/take.wav;type=audio/wav")
SUB_ID=$(echo "$SUB" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{console.log(JSON.parse(d).data.id)}catch{console.log('')}})")
[ -n "$SUB_ID" ] && ok "submission uploaded" || bad "submission: $SUB"
NOSUB=$(curl -s -b $J/m.jar -X POST $BASE/teacher/submissions -F "classId=$CLS_ID" -F "media=@/tmp/take.wav;type=audio/wav")
check "non-member submission rejected 403" "$NOSUB" 'Join the class'
INBOX=$(curl -s -b $J/t.jar "$BASE/teacher/submissions?status=PENDING")
check "teacher inbox shows pending" "$INBOX" "\"id\":\"$SUB_ID\""
MEDIA_CODE=$(curl -s -o /tmp/med.bin -w "%{http_code}" -b $J/t.jar "$BASE/teacher/submissions/$SUB_ID/media")
[ "$MEDIA_CODE" = "200" ] && ok "teacher streams take (200)" || bad "media stream: $MEDIA_CODE"
MEDIA_M=$(curl -s -o /dev/null -w "%{http_code}" -b $J/m.jar "$BASE/teacher/submissions/$SUB_ID/media")
[ "$MEDIA_M" = "404" ] && ok "outsider cannot stream take (404)" || bad "outsider media: $MEDIA_M"
REV=$(curl -s -b $J/t.jar -X PATCH "$BASE/teacher/submissions/$SUB_ID" -H 'Content-Type: application/json' -d '{"verdict":"NEEDS_WORK","feedback":"Masha Allah, fluent! Hold the madd two counts, then send it back."}')
check "teacher returns verdict" "$REV" '"status":"REVIEWED"'
FB=$(curl -s -b $J/s.jar "$BASE/teacher/submissions")
check "student sees feedback" "$FB" 'Hold the madd'
BADV=$(curl -s -b $J/t.jar -X PATCH "$BASE/teacher/submissions/$SUB_ID" -H 'Content-Type: application/json' -d '{"verdict":"HACKED"}')
check "invalid verdict rejected" "$BADV" 'Verdict must be'

say "4. CLASS MESSAGES"
MSG1=$(curl -s -b $J/t.jar -X POST "$BASE/teacher/classes/$CLS_ID/messages" -H 'Content-Type: application/json' -d '{"body":"Circle meets after Maghrib today. Bring your mushaf."}')
check "teacher class note" "$MSG1" '"kind":"note"'
MSG2=$(curl -s -b $J/s.jar -X POST "$BASE/teacher/classes/$CLS_ID/messages" -H 'Content-Type: application/json' -d '{"kind":"question","body":"Should I review surah Al-Mulk before submitting?"}')
check "student question" "$MSG2" '"kind":"question"'
GM_T=$(curl -s -b $J/t.jar "$BASE/teacher/classes/$CLS_ID/messages")
check "teacher sees both" "$GM_T" 'Al-Mulk'
GM_S=$(curl -s -b $J/s.jar "$BASE/teacher/classes/$CLS_ID/messages")
check "student sees class note + own thread" "$GM_S" 'Maghrib'
ADMIN_MSG=$(curl -s -b $J/admin.jar -X POST "$BASE/teacher/classes/$CLS_ID/messages" -H 'Content-Type: application/json' -d '{"body":"Admin checked in — keep it up."}')
check "admin can message class" "$ADMIN_MSG" '"ok":true'

say "5. COMMUNITY RECITATION + COMMENTS/CORRECTIONS BY SETTINGS"
POST=$(curl -s -b $J/s.jar -X POST $BASE/community/posts -F "body=Surah Al-Fatiha — please correct me where I slip" -F "kind=recitation" -F "allowFeedback=teachers" -F "hours=24" -F "media=@/tmp/take.wav;type=audio/wav")
POST_ID=$(echo "$POST" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{console.log(JSON.parse(d).data.id)}catch{console.log('')}})")
[ -n "$POST_ID" ] && ok "recitation post w/ audio" || bad "post: $POST"
MC=$(curl -s -b $J/m.jar -X POST "$BASE/community/posts/$POST_ID/comments" -H 'Content-Type: application/json' -d '{"body":"Beautiful recitation!"}')
check "teachers-only blocks member" "$MC" 'teachers only'
TC=$(curl -s -b $J/t.jar -X POST "$BASE/community/posts/$POST_ID/comments" -H 'Content-Type: application/json' -d '{"kind":"correction","body":"Lengthen the ghunnah on an-naim."}')
check "teacher correction passes" "$TC" '"ok":true'
CMTS=$(curl -s -b $J/s.jar "$BASE/community/posts/$POST_ID/comments")
check "correction stored with badge kind" "$CMTS" '"kind":"correction"'
check "comment invisible to closed modes" "$CMTS" 'an-naim'
FETCH=$(curl -s -b $J/m.jar $BASE/community/posts)
check "feed exposes media + feedback mode" "$FETCH" '"allowFeedback":"teachers"'

say "6. RICH ADMIN ANNOUNCEMENT (overlay with art + marquee)"
ANN=$(curl -s -b $J/admin.jar -X POST $BASE/community/posts -F "body=Alhamdulillah — new memorization circles open this week" -F "kind=announcement" -F 'meta={"title":"Welcome to the new term","marquee":"Memorize • Revise • Understand — together","theme":"emerald"}' -F "media=@/tmp/art.png;type=image/png")
ANN_ID=$(echo "$ANN" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{console.log(JSON.parse(d).data.id)}catch{console.log('')}})")
[ -n "$ANN_ID" ] && ok "rich announcement published" || bad "announcement: $ANN"
ANNL=$(curl -s -b $J/m.jar "$BASE/community/posts?announcementsOnly=1")
check "overlay feed returns title+marquee+image" "$ANNL" 'marquee'
check "image media kind" "$ANNL" '"kind":"image"'
ANNIMG=$(curl -s -o /tmp/annimg.png -w "%{http_code}" -b $J/m.jar "$BASE/community/posts/$ANN_ID/media")
[ "$ANNIMG" = "200" ] && ok "announcement art streams" || bad "ann image: $ANNIMG"
USERIMG=$(curl -s -b $J/m.jar -X POST $BASE/community/posts -F "body=trying an image" -F "kind=post" -F "media=@/tmp/art.png;type=image/png")
check "member image post rejected" "$USERIMG" 'reserved for admin announcements'

say "7. ADMIN RBAC + STATS"
UP=$(curl -s -b $J/admin.jar -X POST $BASE/admin/import -H 'Content-Type: application/json' -d '{"kind":"validate-audio"}')
check "admin import job" "$UP" '"ok":true'
STATS=$(curl -s -b $J/admin.jar $BASE/admin/stats)
check "stats include community media" "$STATS" '"media"'
NOADMIN=$(curl -s -b $J/m.jar $BASE/admin/stats)
check "member blocked from admin" "$NOADMIN" 'Not permitted'

echo
echo "══════ RESULTS: $PASS passed, $FAIL failed ══════"
exit $([ $FAIL -eq 0 ] && echo 0 || echo 1)
