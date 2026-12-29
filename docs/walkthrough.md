# The meeting map and topic history

[Project overview](../README.md) · [简体中文](walkthrough.zh-CN.md)

[Follow one test from Shenzhen to Berlin](https://ming-1984.github.io/WaveAcross/#product) in a read-only example. The 5°C result prompted a retest. The reviewer revised the finding after the same prototype failed at 22°C. [See the two records Pi retrieved](https://ming-1984.github.io/WaveAcross/#edition).

The website uses synthetic records in an isolated organization. A member asked a question on the map. Pi called a read-only tool and Odoo returned the current edition and its sources. The website shows a capture of that response. The screenshots below cover separate workflows. [Open the offline map](https://ming-1984.github.io/WaveAcross/WaveAcross.html) or [run the organization portal](../README.md#run-locally).

## Meeting map

The selected day has six meetings. Dotted lines connect the cities listed in the calendar events. The dots along the bottom show daily activity. Darker dots indicate more discussions.

![Six calendar events on the globe, with daily activity below](images/meeting-map.png)

## Meeting preview

A search for **低温启动复测** (“cold-start retest”) opens the event for Shenzhen and Berlin. The calendar lists a start time of 02:00 UTC. The preview also shows 10:00 in UTC+8 and marks the invitation as pending host confirmation.

![Imported event showing Shenzhen and Berlin, the original UTC time and the local time](images/meeting-preview.png)

## Topic history

In this member view, the later finding says that the cold-start result needs another test. The version 2 excerpt records one failure. Select the reference beneath a passage to read that version of the topic.

<img src="images/topic-brief.png" width="310" alt="Mobile topic summary with links to the current finding, the previous finding and the shared observation">

These are two separate test cases. The desktop screens use a fictional ICS calendar in the offline workspace. The phone screen uses a topic published in an isolated Odoo organization. [Organization guide](../apps/odoo/README.md)
