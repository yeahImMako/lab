export const managementGuide = {
  title: "통제관리 업무지침서",
  classification: "관리부 | 내부 열람용",
  sections: [
    {
      number: "01",
      title: "업무 개요",
      paragraphs: [
        { text: "담당 근무자는 지정된 통제실에서 관리 개체의 접근 여부를 지속적으로 감시하고, 각 개체에 적합한 대응 장치를 운용하여 통제 상태를 유지할 것." },
        { text: "근무 시간은 AM 00시부터 AM 06시까지임." },
      ],
    },
    {
      number: "02",
      title: "관리 개체 및 대응 절차",
      items: [
        {
          title: "FLYING HEAD — 정면 통로 개체",
          subsections: [
            {
              title: "특성",
              paragraphs: [
                { text: "정면 통로를 통해 통제실로 접근함.", bullet: true },
                { text: "접근이 임박할 경우 경보기가 작동함.", bullet: true },
                { text: "침입 직전 특유의 고성이 발생함.", bullet: true },
              ],
            },
            {
              title: "대응 절차",
              paragraphs: [
                { text: "경보음이 발생하면 녹색 스위치를 조작하여 방벽을 폐쇄할 것.", bullet: true, switchColors: ["green"] },
                { text: "방벽이 폐쇄된 상태에서는 개체의 침입을 차단할 수 있음.", bullet: true, switchColors: ["green"] },
                { text: "방벽에 대한 충격음이 발생한 후 개체가 물러나면 방벽을 개방할 것.", bullet: true, switchColors: ["green"] },
                { text: "불필요한 방벽 폐쇄는 전력 소모를 유발하므로 주의할 것.", bullet: true, switchColors: ["green"] },
              ],
            },
          ],
        },
        {
          title: "CRAWLER — 좌측 통로 개체",
          subsections: [
            {
              title: "특성",
              paragraphs: [
                { text: "좌측 통로를 통해 점진적으로 접근함.", bullet: true },
                { text: "접근 과정에서 마찰음 및 기어가는 소리가 발생함.", bullet: true },
                { text: "직접 관측 중에는 이동이 억제되는 특성이 있음.", bullet: true },
              ],
            },
            {
              title: "대응 절차",
              paragraphs: [
                { text: "접근음이 발생하면 좌측 통로를 확인할 것.", bullet: true },
                { text: "개체를 직접 관측하여 추가 접근을 억제할 수 있음.", bullet: true },
                { text: "보라색 스위치를 조작하여 자외선 조사 장치를 가동할 것.", bullet: true, switchColors: ["violet"] },
                { text: "자외선에 지속적으로 노출된 개체는 후퇴함.", bullet: true, switchColors: ["violet"] },
                { text: "직접 관측은 일시적인 접근 억제 수단이며, 개체의 후퇴를 유도하지는 않음.", bullet: true },
              ],
            },
          ],
        },
        {
          title: "SHYBOY — 우측 통로 개체",
          subsections: [
            {
              title: "특성",
              paragraphs: [
                { text: "우측 통로를 통해 점진적으로 접근함.", bullet: true },
                { text: "접근 과정에서 웃음소리와 유사한 발성음이 발생함.", bullet: true },
                { text: "직접 관측 중에는 이동이 억제되나, 관측만으로 침입을 방지할 수 없음.", bullet: true },
              ],
            },
            {
              title: "대응 절차",
              paragraphs: [
                { text: "발성음이 발생하면 우측 통로를 확인할 것.", bullet: true },
                { text: "노란색 스위치를 조작하여 가스 분사 장치를 가동할 것.", bullet: true, switchColors: ["yellow"] },
                { text: "가스 분사 개시 후 약 5초가 경과하면 억제 효과가 발생함.", bullet: true, switchColors: ["yellow"] },
                { text: "충분한 시간 동안 가스를 분사하여 개체의 후퇴를 유도할 것.", bullet: true, switchColors: ["yellow"] },
              ],
            },
          ],
        },
      ],
    },
    {
      number: "03",
      title: "장치 운용 시 주의사항",
      paragraphs: [
        { text: "자외선 조사 장치와 가스 분사 장치를 동시에 운용할 경우 자외선의 개체 억제 효과가 상실됨.", bullet: true, switchColors: ["violet", "yellow"] },
        { text: "방벽과 가스 분사 장치는 동시 운용이 가능함.", bullet: true, switchColors: ["green", "yellow"] },
        { text: "개체별 특성에 맞는 대응 장치를 사용할 것.", bullet: true },
        { text: "불필요한 장치의 상시 가동을 지양할 것.", bullet: true },
      ],
    },
    {
      number: "04",
      title: "전력 관리",
      paragraphs: [
        { text: "통제실의 일부 대응 장치는 제한된 예비 전력을 사용함." },
        { text: "방벽 폐쇄 상태를 유지하는 동안 전력이 소모됨.", bullet: true, switchColors: ["green"] },
        { text: "자외선 조사 장치의 전력 소모 여부는 발전 설비의 상태에 따라 달라질 수 있음.", bullet: true, switchColors: ["violet"] },
        { text: "가스 분사 장치는 예비 전력과 독립적으로 작동함.", bullet: true, switchColors: ["yellow"] },
        { text: "예비 전력이 완전히 소진될 경우 방벽 및 자외선 조사 장치의 운용이 불가능함.", bullet: true, switchColors: ["green", "violet"] },
        { text: "잔여 전력을 수시로 확인하고 필요한 경우에만 장치를 가동할 것.", bullet: true },
      ],
    },
  ],
};
