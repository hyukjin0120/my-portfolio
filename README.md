# MY PROJECT HUB · 업무 개선 포트폴리오

취업 준비, 수영, 시간 관리, 여행 계획에 사용해 온 HTML 도구를 채용담당자가 브라우저에서 조작할 수 있도록 구성했습니다. 메인 화면에서 각 도구의 문제 정의, 요구사항, 해결 방식과 활용 기술을 확인할 수 있습니다. 모든 체험은 가상의 기록으로 시작합니다.

## 내 컴퓨터에서 열기

1. 파일 탐색기에서 이 저장소를 열고, 주소 표시줄에 `powershell`을 입력한 뒤 Enter를 누릅니다.
2. 아래 명령을 실행합니다. Python 3.9 이상이 필요합니다. Windows에서 `py` 명령을 쓸 수 없으면 `python preview.py`를 실행하세요.

   ```powershell
   py -3 preview.py
   ```

3. 브라우저에서 [포트폴리오 열기](http://127.0.0.1:8765/my-portfolio/)를 선택합니다. 창을 열어 둔 동안 접속할 수 있습니다. 서버를 종료하려면 해당 PowerShell 창에서 Ctrl+C를 누릅니다.
4. 포트가 이미 사용 중이면 `py -3 preview.py --port 8766`으로 실행하고 주소의 숫자도 8766으로 바꿉니다. 포트가 달라지면 브라우저 저장 공간도 달라집니다.

미리보기 서버는 이 저장소의 공개 화면과 정적 리소스만 제공합니다. 개인용 허브나 채용공고 서버를 실행할 필요가 없습니다.

## 체험할 화면

| 화면 | 직접 해 볼 작업 |
| --- | --- |
| [MY PROJECT HUB](hub/) | 도구를 검색하고 즐겨찾기에 등록한 뒤 허브 안에서 열기 |
| [채용달력](projects/career/index.html#calendar) | 공고를 등록하고 해당 날짜에서 마감 시각 수정 |
| [지원기업 관리](projects/career/index.html#companies) | 기업 이름과 지원 상태를 바꾸고 연결 공고 확인 |
| [자기소개서 관리](projects/career/index.html#essays) | 같은 공고에 문항과 답변 추가 |
| [MOVELOG](projects/swim/movelog.html) | 운동별 목표와 실제 시간을 기록하고 주간 합계 확인 |
| [수영강습일지](projects/swim/lessons.html) | 50분 강습을 등록하고 MOVELOG에서 메모 수정 |
| [DAYNOTE](projects/daynote/index.html) | 요일별 기준계획과 실제 시간 비교, 23:50부터 이튿날 00:10까지 기록 |
| [삿포로 여행계획](projects/travel/index.html) | 일정·예약을 수정하고 실제 지출 변경 후 남은 예산 확인 |

## 개인용에서 공개용으로 바꾼 부분

| 영역 | 개인용 | 이 저장소의 공개본 |
| --- | --- | --- |
| 허브 | Python이 등록 폴더에서 HTML을 탐색 | 공개 목록의 상대 주소로 이동. 검색, 분류, 즐겨찾기, 허브 안 실행 |
| 취업 관리 | 단일 HTML의 공유 데이터와 공고 수집용 Node.js 서버 | 원본 달력·기업 표·문항 편집기를 같은 문서에서 사용. 방문자가 공고를 수동 등록 |
| 수영 | 개인 일지와 운동 플래너 사이의 데이터 동기화, 원본 파일 저장 | 강습을 한 번 저장하고 MOVELOG가 날짜·시간·메모를 읽어 운동으로 표시. 같은 강습을 오래된 내용으로 덮어쓸 때 변경 안내 |
| 시간 관리 | 개인 설정과 실제 시간 기록, 로컬 백업 | 요일별 기준계획·반복·시간표·통계를 가상 운영팀 예제로 제공 |
| 여행 | 개인 일정과 예약 정보, 첨부 자료, 지도 | 원본의 날짜 카드, 예약 표, 예산 표, 체크리스트를 가상 3일 일정에 적용. 외부 지도, 예약증 첨부, 다통화 환산은 제공 범위에서 제외 |

## 저장 방식

브라우저의 localStorage는 새로고침 후에도 같은 사이트에서 기록을 다시 꺼내 쓸 수 있는 저장 공간입니다. 주소·포트와 브라우저 프로필이 같아야 같은 기록을 볼 수 있습니다. 다른 기기와의 계정 동기화는 제공하지 않습니다. 공개본은 다음 키만 사용합니다.

| 키 | 저장 내용 | 초기화 범위 |
| --- | --- | --- |
| `mph.portfolio.v1.hub.preferences` | 즐겨찾기와 보기 방식 | 허브 설정 |
| `mph.portfolio.v1.career.planner` | 공고, 연결된 기업·일정, 문항과 답변 | 채용 세 화면 |
| `mph.portfolio.v1.swim.data` | 강습 원장, 일반 운동, 루틴, 목표 | 수영 두 화면 |
| `mph.portfolio.v1.daynote.planner` | 할 일, 실제 기록, 요일별 기준계획, 반복 규칙 | DAYNOTE |
| `mph.portfolio.v1.travel.planner` | 여행 날짜, 일정, 예약, 지출, 준비물 | 여행계획 |

정적 호스팅에서도 브라우저가 같은 출처의 저장 공간을 이용할 수 있어, 수영 두 화면의 연동에 별도 서버가 필요하지 않습니다. 샘플 초기화를 누르면 대상 도구가 초기화될 범위를 안내합니다.

## 검증

2026-11-30 기준으로 소스·데이터 검사 **24개**, 미리보기 서버의 요청 처리 검사 **6개**를 통과했습니다. 실제 브라우저 조작과 모바일 화면 검증은 남아 있습니다. 로컬 미리보기 주소는 브라우저와 HTTP 클라이언트에서 모두 연결 시간 초과가 발생했습니다. 서버 응답 처리 검사는 네트워크 소켓 없이 함수를 직접 실행한 결과입니다.

```powershell
node scripts/verify.mjs
py -3 -B scripts/verify_preview.py
```

Node.js 18 이상과 Python 3.9 이상을 사용합니다. 추가 패키지와 개인용 서버가 필요하지 않으며, 검사 과정은 실제 브라우저의 저장 데이터를 변경하지 않습니다. 데이터 검사는 공개본의 실제 함수를 실행하고 저장 공간을 메모리로 모사합니다. 브라우저의 렌더링·클릭·`storage` 이벤트·새로고침 후 유지 여부는 이 검사로 확인할 수 없습니다.

검사에서는 강습 연속 자동 저장이 다른 탭의 최신 메모를 덮어쓰던 문제, 저장 공간을 사용할 수 없을 때 채용 샘플 초기화가 중단되던 문제를 수정했습니다. 채용 HTML에 남아 있던 개인용 사례 라벨도 제거했습니다. DAYNOTE는 기본 목표를 바꾸면 오늘·미래 계획을 갱신하고 과거의 목표는 보존하는 동작을 확인했습니다.

실제 입력값·기대 결과·검사 방법·남은 브라우저 확인 순서는 [기능 검증 기록](verification.html)에 정리했습니다. 미리보기는 GitHub Pages와 같은 `/my-portfolio/` 경로를 사용합니다. 외부 배포 환경은 아직 확인하지 않았습니다.

## 파일 구성

| 경로 | 내용 |
| --- | --- |
| `index.html`, `assets/portfolio.*`, `assets/catalog.js`, `assets/mark.svg` | 포트폴리오 소개, 8개 화면 목록과 상대 주소 |
| `hub/` | 허브 화면, 검색·즐겨찾기·도구 실행 |
| `projects/career/` | 채용달력·지원기업·자기소개서를 공유 데이터로 다루는 단일 HTML과 CSS·JS |
| `projects/swim/` | MOVELOG·강습일지와 공통 저장·충돌 처리 모듈 |
| `projects/daynote/` | DAYNOTE 화면, 시간표·기준계획·주간 합계 |
| `projects/travel/` | 가상 여행의 일정·예약·예산·체크리스트 |
| `assets/demo.css`, `assets/demo.js` | 체험 메뉴, 저장 안내, 도구별 샘플 초기화 |
| `verification.html` | 검증 결과와 브라우저 확인 대기 항목 |
| `scripts/verify.mjs`, `scripts/verify_preview.py` | 재현 가능한 소스·데이터·요청 처리 검사 |
| `preview.py` | 공개 화면만 제공하는 로컬 미리보기 서버 |

공개본 작업은 이 저장소 안에서만 수행했습니다. 원본 개인용 프로젝트와 기존 Git 이력은 변경하지 않았고, commit·push·Publish·Pages 배포는 실행하지 않았습니다.

## GitHub Desktop에서 공개하기

1. **공개 전 확인** — 기존 첫 커밋의 작성자 메타데이터에 개인 이메일이 있습니다. 공개 원격 저장소를 만들기 전에 해당 이메일의 공개 여부나 기존 이력 처리 방법을 먼저 결정하세요. 앞으로 사용할 이메일만 변경해도 이미 만들어진 커밋의 이메일은 남습니다. [GitHub 이메일 설정 안내](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address)
2. GitHub Desktop에서 **File → Add local repository**로 이 저장소를 선택합니다. 이미 열려 있다면 **Changes**에서 공개할 파일을 검토합니다. [기존 저장소 열기](https://docs.github.com/en/desktop/adding-and-cloning-repositories/adding-a-repository-from-your-local-computer-to-github-desktop)
3. 이메일 처리를 마친 뒤 커밋 작성자 설정을 확인합니다. **Summary**에 변경 설명을 입력하고 **Commit to main**을 선택합니다. 처음 원격 저장소를 만드는 경우 **Publish repository**, 이미 원격이 연결되어 있다면 **Push origin**을 사용합니다.
4. GitHub 웹에서 **Settings → Pages → Deploy from a branch → main → /(root) → Save**를 선택합니다. 배포가 끝나면 Pages가 표시한 주소에서 도구 하나를 열고 새로고침해 확인하세요. [공식 Pages 설정 안내](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
