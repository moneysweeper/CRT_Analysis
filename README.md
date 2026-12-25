# CRT_Analysis
CRT (Candle Range Theory) 분석 웹페이지

Render Static Site에서 feature/crt-dashboard 브랜치를 선택하고 Publish Directory를 . 으로 설정합니다. 별도 빌드와 API 키가 필요 없습니다.

index.html은 Binance 현물 USDT 5종의 캔들과 전일 종가 대비 등락률(한국 시간 09시 기준)을 브라우저에서 10초 간격으로 조회합니다. 거래소 접근 제한, 네트워크 상태, 기기 시계에 따라 표시가 지연될 수 있습니다. 15분봉 연결 실패 시 snapshot.js의 과거 마감봉을 표시합니다. 다른 시간봉은 연결을 재시도합니다.

직전 봉 고가 또는 저가 돌파 후 범위 복귀를 스윕으로 분류합니다. 양쪽을 넘으면 양방향으로 구분합니다. 기존 영상 계산기는 calculator.html에 있습니다.

오더블록 계산은 moneysweeper/turtlesoup (32e5ea3)의 구현을 사용합니다. order-block.js는 Flux Charts의 Volumized Order Blocks를 기반으로 하며 MPL 2.0이 적용됩니다. 체크 시 각 시간봉의 최근 300개 봉 중 마감봉으로 계산합니다. 메인 차트 아래에는 가격 범위와 체결량 비율이 표시됩니다.

## ICT 5단계 텔레그램 알림

알림 사용 시 Render에서 **Web Service**로 배포합니다. 기존 Static Site에서는 차트만 동작합니다.

1. GitHub 저장소의 `feature/crt-dashboard` 브랜치와 Node 런타임을 선택합니다.
2. Build Command는 `node --check server.js`, Start Command는 `node server.js`로 설정합니다. Node 22 이상을 권장합니다.
3. Render Environment에 `TELEGRAM_BOT_TOKEN`과 `TELEGRAM_CHAT_ID`를 비밀값으로 등록합니다. 토큰을 저장소나 브라우저 코드에 넣지 마세요. 봇과 대화를 시작하거나 대상 그룹에 봇을 추가하고 발송 권한을 부여합니다.
4. Web Service 주소에서 ICT를 켜고 30분 또는 1시간 차트를 열어 둡니다.

화면에 보이는 탭의 선택 종목과 차트 시간봉만 감시합니다. 마지막 마감봉이 5단계 FVG를 확정하면 서버가 Binance 데이터를 재검증합니다. 이미 다음 봉이 마감된 신호는 소급 발송하지 않습니다. 6단계 진입 알림은 없습니다. 브라우저를 닫거나 백그라운드로 이동하면 감시가 중단됩니다.

수신처는 서버 공통입니다. 공개 배포 시 다른 방문자도 실제 신호에 대한 발송을 유발할 수 있습니다. 개인용이면 서비스 접근을 제한하세요. 한 서버 프로세스에서 종목·시간봉·마감 시각별 중복을 막습니다. 재시작, 다중 인스턴스, 전송 응답 유실 후 재시도 시 중복될 수 있습니다.
