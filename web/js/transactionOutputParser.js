const REGISTER_INFO = {
    TPM_ACCESS:{base:0x000,size:4},
    TPM_INT_ENABLE:{base:0x008,size:4},
    TPM_INT_VECTOR:{base:0x00C,size:1},
    TPM_INT_STATUS:{base:0x010,size:4},
    TPM_INTF_CAPABILITY:{base:0x014,size:4},
    TPM_STS:{base:0x018,size:4},
    TPM_DATA_FIFO:{base:0x024,size:null},
    TPM_INTERFACE_ID:{base:0x030,size:4},
    TPM_DATA_CSUM_ENABLE:{base:0x034,size:4},
    TPM_DATA_CSUM:{base:0x038,size:4},
    TPM_XDATA_FIFO:{base:0x080,size:null},
    TPM_DID_VID:{base:0xF00,size:4},
    TPM_RID:{base:0xF04,size:1}
};


class TransactionOutputParser {

    static format(text){

        if(!text)
            return "";

        if(text.includes("Status : FRAGMENT"))
            return text;

        if(text.includes("========== TPM COMMAND =========="))
            return "TPM_COMMAND\n" + text;

        if(text.includes("========== TPM RESPONSE =========="))
            return "TPM_RESPONSE\n" + text;

        if(!text.includes("========== REGISTER =========="))
            return text;

        return this.parseRegisterOutput(text);
    }


    static parseRegisterOutput(text){

    const sections =
        text.split(/========== (MOSI|MISO) ==========/);

    let output=[];

    let transactionOperation = "";

    for (let i = 1; i < sections.length; i += 2) {

        const stream = sections[i];
        const body = sections[i + 1];

        if (!body || body.trim()==="")
            continue;

        const info = this.extractHeader(body);


        if(info.operation)
            transactionOperation = info.operation;


        if (
            stream === "MISO" &&
            transactionOperation === "WRITE"
        ){
            output.push(
                "========== MISO ==========\n\nMISO not shown since it is not valid for register WRITE operations."
            );
            continue;
        }


        output.push(
            this.parseRegisterSection(stream,body)
        );
    }

    return output.join("\n\n");
}

    static parseRegisterSection(stream,body){

        body=
            body.replace(
                /Description:[\s\S]*?(?=\n------------------------------------------------------------)/,
                ""
            );


        body=
            body.replace(
                /\nSummary:[\s\S]*/,
                ""
            );


        const info=
            this.extractHeader(body);


        const bits=
            this.extractBitFields(body);
let showBits = true;


if(
    (info.operation==="READ" && stream==="MOSI") ||
    (info.operation==="WRITE" && stream==="MISO")
)
{
    showBits = false;
}


return this.buildOutput(
    stream,
    info,
    showBits ? this.filterBitRange(bits,info) : []
);

        return this.buildOutput(
            stream,
            info,
            this.filterBitRange(bits,info)
        );
    }


    static extractHeader(body){

        const get=(name)=>{

            const r=
                body.match(
                    new RegExp("^"+name+"\\s*:\\s*(.+)$","m")
                );

            return r?r[1].trim():"";
        };


        return {
            interface:get("Interface"),
            operation:get("Operation"),
            byteLength:get("Byte Length"),
            locality:get("Locality"),
            address:get("Register Addr"),
            register:get("Register Name"),
            payload:get("Payload")||get("Response Payload")
        };
    }


    static extractBitFields(body){

        let bits=[];

        const regex=
        /\[(.*?)\]\s*(.*?)\n\nPurpose:\n([\s\S]*?)\n\nCurrent Interpretation:\n([\s\S]*?)(?=\n\n\[[^\n]+\]|$)/g;


        let match;


        while((match=regex.exec(body))!==null){

            bits.push({

                range:match[1].trim(),
                name:match[2].trim(),
                purpose:match[3].trim(),
                interpretation:match[4].trim()

            });
        }


        return bits;
    }



    static filterBitRange(bits,info){

        const reg=
            REGISTER_INFO[info.register];


        if(!reg || reg.size===null)
            return bits;


        const addr=
            parseInt(info.address,16);


        const offset=
            addr-reg.base;


        const length=
            Number(info.byteLength);


        const start=
            offset*8;


        const end=
            (offset+length)*8-1;



        return bits.filter(bit=>{

            let msb;
            let lsb;


            if(bit.range.includes(":")){

                let r=
                    bit.range.split(":")
                    .map(Number);


                msb=Math.max(r[0],r[1]);
                lsb=Math.min(r[0],r[1]);

            }
            else{

                msb=Number(bit.range);
                lsb=Number(bit.range);

            }


            return (
                msb>=start &&
                lsb<=end
            );

        });
    }



    static buildOutput(stream,info,bits){

        let lines=[];


        lines.push(`========== ${stream} ==========`);
        lines.push("");
        lines.push("========== REGISTER ==========");

        lines.push(`Interface      : ${info.interface}`);
        lines.push(`Operation      : ${info.operation}`);
        lines.push(`Byte Length    : ${info.byteLength}`);
        lines.push(`Locality       : ${info.locality}`);
        lines.push(`Register Addr  : ${info.address}`);
        lines.push(`Register Name  : ${info.register}`);


        if(stream==="MOSI")
            lines.push(`Payload        : ${info.payload}`);
        else
            lines.push(`Response Payload: ${info.payload}`);


        if(bits.length)
            lines.push("");


        for(const bit of bits){

            lines.push(
                `[${bit.range}] ${bit.name}`
            );

            lines.push(
                `Purpose: ${bit.purpose}`
            );

            lines.push(
                `Interpretation: ${bit.interpretation}`
            );

            lines.push("");
        }


        return lines.join("\n").trim();
    }

}


window.TransactionOutputParser =
    TransactionOutputParser;