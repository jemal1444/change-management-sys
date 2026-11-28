package com.bank.bitscom.dashboard;

import com.bank.bitscom.records.*;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/api/v1/dashboard")
public class DashboardController {
    private final RecordRepository repository;
    public DashboardController(RecordRepository repository){this.repository=repository;}
    @GetMapping("/summary") public Map<String,Object> summary(){
        List<RecordEntity> all=repository.findAll(); Map<String,Long> byType=new LinkedHashMap<>(); Map<String,Long> byStatus=new LinkedHashMap<>();
        for(RecordType t:RecordType.values()) byType.put(t.name(),all.stream().filter(r->r.getType()==t).count());
        for(RecordStatus s:RecordStatus.values()) byStatus.put(s.name(),all.stream().filter(r->r.getStatus()==s).count());
        long open=all.stream().filter(r->!List.of(RecordStatus.CLOSED,RecordStatus.RESOLVED,RecordStatus.REJECTED).contains(r.getStatus())).count();
        long critical=all.stream().filter(r->"CRITICAL".equalsIgnoreCase(r.getPriority())).count();
        return Map.of("total",all.size(),"open",open,"critical",critical,"byType",byType,"byStatus",byStatus);
    }
}
