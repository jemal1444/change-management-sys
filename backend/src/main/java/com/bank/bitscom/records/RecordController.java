package com.bank.bitscom.records;

import jakarta.validation.Valid;
import org.springframework.data.domain.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/records")
public class RecordController {
    private final RecordService service;
    public RecordController(RecordService service){this.service=service;}
    @GetMapping public Page<RecordResponse> search(@RequestParam(required=false) RecordType type,@RequestParam(required=false) String search,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size,@RequestParam(defaultValue="createdAt,desc") String sort){
        if(size<1||size>100) throw new IllegalArgumentException("size must be between 1 and 100");
        String[] parts=sort.split(","); Sort s=parts.length>1&&parts[1].equalsIgnoreCase("asc")?Sort.by(parts[0]).ascending():Sort.by(parts[0]).descending();
        return service.search(type,search,PageRequest.of(Math.max(page,0),size,s));
    }
    @PostMapping public RecordResponse create(@Valid @RequestBody RecordRequest request){return service.create(request);}
    @GetMapping("/{id}") public RecordResponse get(@PathVariable Long id){return service.get(id);}
    @PutMapping("/{id}") public RecordResponse update(@PathVariable Long id,@Valid @RequestBody RecordRequest request){return service.update(id,request);}
    @DeleteMapping("/{id}") public void close(@PathVariable Long id){service.close(id);}
}
