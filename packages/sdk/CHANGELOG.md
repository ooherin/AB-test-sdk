# 변경 기록

버전은 [SemVer](https://semver.org/lang/ko/)를 따른다. 새 버전을 위에 쓴다.

## 0.1.0

첫 버전이다.

- `createABTest`: 익명 방문자 ID, 그룹 할당 조회, 노출과 전환 전송. 전환은 `abTest.trackConversion('reservation_completed')`처럼 기록한다
- 이벤트 전송: 최대 10개씩 묶어 보내고, 실패하면 같은 `eventId`로 최대 3회 재시도하며, 페이지를 떠날 때 남은 이벤트를 보낸다
- `@ab-test/sdk/react`: `ABTestProvider`, `useExperiment`
- 서버 렌더링에서 요청이나 저장소 접근 없이 동작한다
