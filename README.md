# lab

## 통제관리역

## 실행

프로젝트 폴더에서 VS Code의 Live Server를 실행하거나 GitHub Pages에 배포합니다. 대화 JSON은 `dialogue/` 아래에서 상대 경로로 읽으므로 `file://`로 직접 열기보다 HTTP(S) 환경에서 실행해야 합니다.

타이틀 배경은 `assets/title.webp`를 사용합니다. 파일을 추가하기 전에는 진녹색 배경이 표시됩니다. 신규 근무자는 이름을 입력하고, 개발자 모드는 이름 입력 없이 Day 1 PM11 출근 대화로 진입합니다. 개발자 모드의 대화에는 `관리자`라는 이름이 사용됩니다. 실제 근무는 기존대로 컴퓨터에서 시작합니다.

신규 근무자 등록 시 엘리 대리(기본값) 또는 최유진 주임을 담당자로 선택할 수 있습니다. 선택은 해당 게임 동안 Day 전환과 사망 후 재시작에도 유지되며, 대화 내용과 게임 조건은 공유합니다. 개발자 모드는 엘리 대리로 시작합니다.

근무 중 게임 시간 1초는 현실 시간 0.5초로 진행되어, 한 Day의 근무 600초는 현실 시간 약 5분입니다. 개발자 모드는 일반 모드보다 10배 빠르므로 약 30초입니다. 근무 전 대기와 Day 전환 시간은 별도입니다.

## GitHub Pages 배포

Git 설치 후 프로젝트 폴더의 터미널에서 다음 명령을 실행합니다. GitHub에 먼저 빈 저장소를 만들고 주소를 자신의 저장소 주소로 바꿉니다.

```powershell
git init
git branch -M main
git add .
git status --short
git commit -m "Initial game release"
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

업로드 전 `git status --short`에서 공개할 파일을 확인합니다. 원본 Blender 파일, 백업, 임시 파일, 환경 변수 및 개인 키는 `.gitignore`로 제외합니다. 외부 이미지와 오디오 등의 공개·배포 권한도 확인하십시오.

저장소의 **Settings → Pages**에서 **Deploy from a branch**, `main`, `/(root)`를 선택하고 저장합니다. 배포가 완료되면 `https://<사용자명>.github.io/<저장소명>/`으로 접속할 수 있습니다. Three.js는 외부 CDN에서 로드되므로 인터넷 연결이 필요합니다.

배포된 파일은 누구나 볼 수 있습니다. 게임 내 패스워드는 보안 기능이 아니며 `?dev=1` 개발자 패널도 접속자가 사용할 수 있습니다.

## 대화 파일

- `dialogue/dialogueSystem.js`: JSON 로딩·검증, 대화 큐, 선택지, 답장 대기, 호감도 조건, 발견 보고, 일일 연락 상태를 관리합니다.
- `dialogue/dialogueConfig.js`: 호감도 구간, 답장 지연, 메시지 간격, 우선순위, 사적 대화 횟수, 안부 발생 간격을 설정합니다.
- `dialogue/day1.json`~`day5.json`: Day별 출근 대화와 주요 서사를 둡니다. Day 1~5 출근 대화와 Day 4 힌트 대화가 작성되어 있습니다.
- `dialogue/reports.json`: 최초 발견 보고 선택지와 답장 대사를 둡니다. 현재 게임과 연결된 첫 6개 사건과 좌측 잔해·격벽 고장·허위 사이렌 보고 데이터가 포함됩니다.
- `dialogue/private.json`: 사적 대화 진입 문구, 호감도 낮음 대화, 10개 소재와 후속 선택지 대화를 둡니다.
- `dialogue/checkin.json`: 호감도 구간별 무작위 안부 메시지와 응답 대화를 둡니다.
- `dialogue/ending.json`: 노멀 및 히든 엔딩 대화를 둡니다.

Day 4의 PM 11 주요 서사는 `day4.json`의 `storyHooks`에 미구현 상태로 준비되어 있습니다. 대화가 작성되면 해당 항목을 `ready`로 바꾸고 연결된 대화 ID를 `dialogues` 배열에 추가합니다.

## 대화 유형 용어 대응표

앞으로 대화 시스템 수정에서는 아래 분류명을 사용합니다.

| 용어 | 실제 역할 | 데이터 위치 | 대화 실행 식별자 | 주요 함수·변수 |
|---|---|---|---|---|
| `dailyBriefing` | 매일 근무 시작 전의 11시 출근 대화 | `dialogue/day1.json` ~ `dialogue/day4.json`; Day 5는 `dialogue/day5.json` | 노드 `type: "prework"`, 경우에 따라 `type: "mandatory"` 또는 `"narrative"` | `beginDay()`, `preworkNodes`, `blockingJobs`, `blockingChoiceGroups`, `workStartUnlocked` |
| `workReport` | 이상 현상 최초 발견, 보고 선택지와 엘리 답장 | `dialogue/reports.json` | 선택지 `kind: "report"`, 답장 `kind: "report-reply"`, 확인 선택지 `kind: "report-confirm"` | `discoverEvent()`, `_offerNextReportChoice()`, `_selectReport()`, `_selectReportConfirmation()`, `eventStates` |
| `privateChat` | `뭐하세요?` 진입과 사적 후속 대화 | `dialogue/private.json` | 선택지 `kind: "private-entry"`, 후속 `kind: "private-follow-up"`, 답장 `kind: "private-reply"` 또는 `"private-follow-up-reply"` | `_offerPrivateEntry()`, `_selectPrivateEntry()`, `_offerPrivateFollowUps()`, `_selectPrivateFollowUp()`, `privateUsesToday`, `privateSession`, `privateTopicIdsUsed` |
| `checkIn` | 엘리가 근무 중 무작위로 먼저 보내는 안부 대화 | `dialogue/checkin.json` | 노드 `type: "checkin"`, 응답 선택지 `kind: "checkin-reply"` | `onGameTimeTick()`, `forceCheckin()`, `checkinPending`, `lastCheckinGameTime`, `lastCheckinId` |
| `hintDialogue` | Day 4 근무 중 호감도 90 이상의 힌트 대화 | `dialogue/day4.json` | `day4.hint.*` | `tryStartDay4HintDialogue()`, `hintDialogueActive` |
| `storyEvent` | 특정 시각·조건 또는 향후 서사 분기 | 현재 `dialogue/day4.json`의 `storyHooks`; 반전 미작성 | `storyHooks.status`, 노드 `type: "mandatory"` 또는 `"narrative"` | `storyHooks`, `beginDay()`, `_priority()`, `flags`, `eventStates`, `nextDialogueId`, `endCondition` |

`11시 대화`는 `dailyBriefing`의 별칭입니다.

### 독립 관리 현황

- `dailyBriefing`: `DialogueSystem.beginDay()`와 `blockingJobs`가 근무 시작 상태를 관리합니다. 근무 시작 전 대화가 완료되기 전에는 업무 시작이 열리지 않도록 구분되어 있습니다.
- `workReport`: 최초 발견 기록과 보고 상태는 `eventStates`에 저장됩니다. 발견 순서가 빠른 보고부터 하나씩 선택지로 제공되고, 답장 큐와 확인 선택지가 별도로 관리됩니다.
- `privateChat`: 일일 사용 횟수, 후속 대화 횟수, 사용한 소재는 사담 전용 변수로 관리됩니다. 답장 지연과 후속 대화 큐는 대화 엔진의 일반 큐에 들어가지만 사담 종류와 상태는 별도 변수로 구분됩니다.
- `checkIn`: 확률 발생 시각, 최소 발생 간격, 현재 처리 중 상태, 직전 메시지 ID는 안부 전용 변수로 관리됩니다. 응답 선택지는 별도 `checkin-reply` 종류로 구분됩니다.
- `storyEvent`: 현재는 `storyHooks`와 특정 노드의 `day`, `time`, `conditions`, `endCondition`으로 분류·상태를 관리합니다. Day 4 반전은 아직 미작성입니다.

- `hintDialogue`: Day 4 실제 근무 중 호감도 90 이상이고 다른 대화가 진행 중이 아닐 때 시작됩니다. 선택지를 기다리는 동안 다른 대화는 보류되지만 게임 시간과 괴물은 계속 진행됩니다.

공통 대화 큐(`queue`, `_drain()`)와 타이핑 표시기는 대화 유형이 공유하지만, 우선순위, 상태 변수, 선택지 종류, 데이터 파일은 유형별로 구분되어 있습니다.

## 대사와 선택지 작성

대사는 해당 Day 또는 유형의 JSON `dialogues` 배열에 노드를 추가합니다. 각 노드에는 중복되지 않는 `id`, `type`, 선택적 Day·시각·조건, `lines`를 둡니다.

```json
{
  "id": "day2.prework.greeting",
  "type": "prework",
  "day": 2,
  "time": "PM11",
  "conditions": { "affectionMin": 40, "affectionMax": 60 },
  "lines": [
    { "speaker": "elly", "text": "안녕하세요, {playerName}님." }
  ],
  "choices": [
    {
      "id": "answer",
      "text": "네, 안녕하세요.",
      "affectionDelta": 1,
      "nextDialogueId": "day2.prework.reply"
    }
  ]
}
```

`speaker`는 `elly`, `player`, `system` 중 하나입니다. `{playerName}`은 입력한 이름으로 치환되며 화면에는 `textContent`로 출력되어 HTML로 실행되지 않습니다. 한 메시지에 여러 문장을 넣거나 `lines`에 여러 메시지 노드를 추가할 수 있습니다.

선택지는 `choices`에 추가합니다. `id`와 `text`는 필수이고, 필요에 따라 `conditions`, `affectionDelta`, `nextDialogueId`, `flagsSet`, `event`를 설정합니다. 선택지를 사용하면 메시지가 오른쪽에 표시되고 선택지는 제거됩니다. 호감도·연락 횟수 정보는 선택지 문구에 자동으로 노출되지 않습니다.

## 호감도와 분기

호감도 시작값은 50, 범위는 0~100입니다. 답장 지연과 사적 대화의 사용 횟수·후속 대화 제한은 `dialogueConfig.js`에서 관리합니다. JSON의 `conditions`에서 다음 조건을 사용할 수 있습니다.

이상 현상 보고 선택지는 여러 사건이 발견되어도 하나만 표시됩니다. 첫 사건 보고가 답변을 완료하면 다음 미보고 사건의 선택지가 나타납니다. 보고 답변 완료 시 호감도는 +1이고, Day 하나를 완료하면 호감도는 +10입니다.

업무 대화(`workReport`)의 엘리 답장은 호감도 구간과 무관하게 1~5초 사이에서 무작위로 도착합니다. 답장 지연 범위는 `dialogueConfig.js`의 `workReport.minimumReplyDelayMs`와 `workReport.maximumReplyDelayMs`에서 변경할 수 있습니다.

엘리의 「작성 중」 표시는 실제 말풍선이 송출되기 1.5~3초 전에 나타납니다. 범위는 `dialogueConfig.js`의 `typingLeadMs.minimum`과 `typingLeadMs.maximum`에서 변경할 수 있습니다.

안부 대화(`checkIn`)는 게임 시간 기준 200초마다 발생합니다. 간격은 `dialogueConfig.js`의 `checkin.intervalGameSeconds`에서 변경할 수 있습니다.

사담 또는 업무 대화가 진행 중에는 새 안부 대화가 시작되지 않습니다. 사담은 선택부터 후속 대화 또는 무응답 종료까지, 업무 대화는 보고 선택부터 Elly 답변과 `네, 알겠습니다.` 확인까지 진행 상태로 관리됩니다.

업무 대화의 공통 보고 선택지를 클릭하면 사담 진입 선택지(`뭐 하는지 묻는다(사담)`)도 제거됩니다.

Day가 변경되면 채팅 말풍선과 모든 대화 선택지를 비우고 사담·안부·업무 진행 상태를 초기화합니다. 최초 이상 현상 발견 기록은 유지되므로 이미 발견된 사건은 다음에 다시 최초 발견으로 처리되지 않습니다.

다른 대화 선택지나 사담 진입·후속 선택지를 사용하면 현재 안부 응답 선택지(`네, 잘하고 있습니다.`)도 제거됩니다. 중복 대화 기회가 동시에 남지 않도록 이벤트 선택 시점에 정리합니다.

호감도가 60 미만이면 근무 중 사적 대화 선택지 `뭐하세요?`를 노출하지 않습니다. 호감도 60 이상부터 노출되며, 60에서는 낮은 호감도 사적 대화를 사용하고 61 이상에서는 10개 소재와 후속 대화를 사용합니다.

사담 진입 화면의 선택지 문구는 `뭐 하는지 묻는다(사담)`이며, 선택 시 실제 플레이어 말풍선에는 `대리님. 뭐 하고 계세요?`가 출력됩니다.

엘리는 먼저 만남, 사적 소재 또는 사담을 제안하지 않습니다. 사담은 플레이어가 진입한 이후 Elly가 업무와 일상 사이에서 답변을 이어가며, 안부 대화도 특별한 사적 만남을 먼저 제안하는 표현을 사용하지 않습니다.

- `affectionMin`, `affectionMax`
- `day`, `days`, `minimumDay`, `maximumDay`
- `time` (예: `PM11`, `AM03`)
- `flagsAll`, `flagsNone`
- `eventStatuses` (사건 ID별 보고 상태)

새 분기는 새 대화 ID를 만들고 `nextDialogueId`로 연결합니다. `flagsSet`으로 진행 플래그를 저장할 수 있습니다. 시스템은 중복 ID와 존재하지 않는 분기 ID를 콘솔에 보고하며, 잘못된 데이터 파일이나 노드는 나머지 데이터 로드를 막지 않습니다.

## 게임 이벤트 연결

현재 게임의 실제 이벤트와 연결된 보고 ID는 `front_alarm_first`, `front_defense_success`, `crawler_crawl_first`, `crawler_arm_seen_first`, `shy_laugh_first`, `battery_low_first`입니다. 크롤러 팔 발견은 모델이 카메라 안에 있고 가려지지 않은 경우에만 기록합니다.

`left_corridor_debris_first`, `gate_failure_first`, `false_siren_first`는 현재 게임에 해당 이벤트가 구현되어 있지 않아 연결되지 않았습니다. 실제 이벤트 함수를 구현한 뒤 해당 함수에서 `dialogueSystem.discoverEvent(eventId)`를 호출합니다. 미구현 이벤트를 임의로 발생시키지 않습니다.

대화 노드의 `event` 필드는 현재 개발자 콘솔에 기록되는 연결 지점입니다. 실제 게임 동작이 필요하면 `main.js`의 `handleDialogueGameEvent`에 해당 이벤트 처리를 추가합니다.

## 컴퓨터

출근 대화가 끝나면 모니터 화면을 클릭하여 컴퓨터를 열 수 있습니다. 근무 시작은 컴퓨터의 확인 창에서 기존 근무 시작 처리를 실행합니다. 근무 중에는 컴퓨터를 사용해도 게임이 계속 진행됩니다. Day 1~4는 시간이 끝나면 자동 종료하고, 업무명령서를 확인했다면 다음 근무 여부를 선택합니다. Day 5는 시간이 끝난 뒤 컴퓨터의 업무 종료를 눌러 노멀 엔딩으로 진입합니다.

관리지침은 `managementGuide.js`, 업무명령하달서는 `computerDocuments.js`에서 별도로 관리합니다. 관리지침의 `sections`에 항목 번호·제목과 본문을, `items` 및 `subsections`에 개체별 소제목과 본문을 입력합니다. 본문 객체의 `text`는 문장이고 선택적인 `bullet`은 글머리표를 표시합니다. `switchColors`에 `green`, `yellow`, `violet`을 지정하면 해당 문장 앞에 스위치 색상이 표시됩니다. 엘리 대리 폴더는 패스워드로 잠금 해제하며, 잘못 입력하면 당일 5회까지 시도할 수 있습니다. 최초 실패로 표시된 힌트와 인증 성공 상태는 이후 Day에도 유지하고, 실패 횟수는 정상적인 다음 Day 전환에 초기화합니다. 현재 저장·불러오기는 구현되어 있지 않아 이 상태는 게임 세션에만 유지됩니다. 패스워드 검사는 브라우저에서 실행되는 게임 연출이며 실제 보안 수단이 아닙니다.

몬스터 최종 공격이 끝나면 게임오버가 표시됩니다. 다시하기는 해당 Day의 PM11 출근 대화 직전 체크포인트로 되돌리며, 이전 Day까지 누적된 상태는 유지합니다. 체크포인트는 현재 브라우저 세션에만 보관됩니다.

업무명령서를 실제로 열면 사실확인 상태가 활성화되며, 관리지침을 여는 것만으로는 활성화되지 않습니다. Day 1~4 종료 후 `근무한다`는 다음 Day로, `근무에 나오지 않는다`는 히든 엔딩으로 진행합니다. Day 5는 사실확인 여부와 관계없이 업무 종료 후 노멀 엔딩으로 진행합니다. 두 서사 엔딩은 같은 채팅 UI를 사용하고 일반 몬스터 게임오버와 구분됩니다.

게임 내 날짜는 Day 1부터 Day 5까지 각각 12월 19일에서 23일입니다.

## 사운드 분류

- 효과음: 스위치 조작·괴물 이벤트처럼 짧은 단일 효과음입니다.
- 환경음: 게임 시작 후 계속 반복 재생되는 상시 환경음입니다.
- 개별환경음: 상시 환경음과 별도로 재생되는 간헐적 환경음입니다.

상시 환경음은 `GAME_CONFIG.ambient.soundUrl`로 지정됩니다.
개별환경음은 `assets/sound/hh/`에 넣습니다. 게임 시간 120초마다 30% 확률로 해당 폴더의 오디오 파일 하나를 재생합니다. Live Server에서는 새 파일도 다음 재생 판정에 자동 반영됩니다. GitHub Pages처럼 폴더 목록을 제공하지 않는 서버에서는 `main.js`의 `GAME_CONFIG.ambient.individual.staticFiles` 목록을 사용하므로, 새 파일을 배포할 때 이 목록에도 파일명을 추가해야 합니다. 간격과 확률은 각각 `intervalGameSeconds`와 `chance`로 조정할 수 있습니다.

노란 버튼, 움직이는 문, 보라 버튼, 무전 알림, 빨간 경고등의 효과음은 각각 `assets/sound/gas/`, `door/`, `violet/`, `radio/`, `siren/`의 파일 경로를 코드에 직접 지정합니다. 노란 버튼의 가스 효과음은 활성화할 때 3초 동안 점점 작아지며 한 번 재생되고, 그 전에 비활성화하면 정지합니다. 보라 버튼의 효과음은 활성화된 동안 반복하고 비활성화되면 정지합니다. 문은 닫힐 때와 열릴 때 각각 다른 효과음을 이동 중 반복하며, 닫힐 때의 효과음은 도착 전에 서서히 작아집니다. 사이렌은 경고가 끝나면 정지합니다.

Main은 수치 60에서 `main/mainscary.mp3`를 재생하고 90에서 빨간 조명과 사이렌을 켭니다. Crawler와 Shyboy는 각각 수치 20, 40, 60, 80에 도달할 때 50%, 70%, 80%, 100% 볼륨으로 예고음을 재생합니다. Crawler의 `crawler1.mp3`와 `crawler2.mp3`는 동시에 재생합니다. Shyboy는 `shy boy/shyboyscary3.m4a`를 브라우저 호환 MP3로 변환한 파일에서 웃음 구간 하나를 무작위로 재생합니다.

Crawler와 Shyboy는 접근 및 후퇴 시 최초 높이를 유지하며 수평으로 이동합니다. Crawler는 수치 100에서 관측 여부와 관계없이 공격하고, 카메라가 왼쪽으로 돌며 손이 화면 앞에 오도록 이동합니다. Shyboy는 공격 중에도 최초 높이를 유지합니다.

## 개발자 테스트 패널

개발자 모드에서는 PM11 대기 중 `PM11 스킵 · 근무 시작` 버튼으로 출근 대화를 건너뛰고 바로 근무를 시작할 수 있습니다.

주요 장면 미리보기에서 정면 괴물·크롤러·샤이 가이 데스, 노멀 엔딩, 히든 엔딩, 힌트 대화를 실행할 수 있습니다. 버튼을 누르면 5초 동안 일반 근무 속도로 진행한 뒤 패널을 숨기고 장면을 시작하며, 장면이 끝나면 패널이 다시 표시됩니다.

URL에 `?dev=1`을 붙여 Live Server로 실행한 뒤 `F8` 키로 패널을 열고 닫습니다. 테스트 패널의 대화 엔진·플레이어 이름·호감도·Day·시각·보고 기록·대화 출력은 실제 대화 진행 상태와 별도로 관리됩니다.

패널에서 Day와 시각을 적용하고, 대화 ID 실행, 사건 발견, 안부 강제 발생, 답장 대기·타이핑 생략, 사적 연락 횟수 초기화, 발견 기록 초기화, 데이터 다시 불러오기를 할 수 있습니다. 게임 공격/배터리 테스트 스위치는 개발자 모드에서만 사용할 수 있으며 패널을 닫으면 해제됩니다. 일반 실행 URL에는 패널을 여는 F8 동작이 등록되지 않습니다.

개발자 패널에서 패스워드와 사실확인 상태, Day 4 대화, 근무 완료 및 두 엔딩을 시험할 수 있습니다. 힌트 대화 강제 실행은 Day 4 근무 중에는 실제 게임에서, 그 외에는 분리된 테스트 대화에서 실행됩니다. 관리자 Day 선택은 정상적인 Day 완료가 아니므로 실패 횟수를 초기화하지 않습니다.

개발자 모드에서는 괴물 수치 조정, 강제 공격, 게임오버 및 체크포인트 재시작을 사용할 수 있습니다. 패널에 몬스터별 메커니즘과 현재 Day의 초당 트리거 증가 확률, 몬스터 위치, 목표·실제 단계, 가시성 및 이동 보류 상태가 표시됩니다.

테스트 대화집의 출근 대화, 호감도 구간별 안부 메시지, 10개 사적 대화 소재와 보고 답변이 데이터로 입력되어 있습니다. Day 4 반전은 미작성 상태입니다.
